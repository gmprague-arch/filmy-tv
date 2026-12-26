"""Stáhne z TMDB seznamy filmů, seriálů a koncertů do složky data/."""
import concurrent.futures as cf, datetime, json, os, sys, time, unicodedata
import urllib.error, urllib.parse, urllib.request

KEY = os.environ.get("TMDB_API_KEY", "").strip()
API = "https://api.themoviedb.org/3"
NOW = datetime.date.today()
YEARS = range(2015, NOW.year + 1)
PER_YEAR = 100

def get(path, **params):
    headers = {"Accept": "application/json"}
    if len(KEY) > 40:
        headers["Authorization"] = "Bearer " + KEY
    else:
        params["api_key"] = KEY
    url = f"{API}{path}?{urllib.parse.urlencode(params)}"
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 401:
                sys.exit("TMDB odmítlo klíč. Zkontrolujte secret TMDB_API_KEY.")
            if e.code == 404:
                return None
            if e.code != 429 and e.code < 500:
                raise
        except (urllib.error.URLError, TimeoutError):
            pass
        time.sleep(2 ** attempt)
    raise RuntimeError("TMDB neodpovídá: " + path)

# název v aplikaci: (žánr filmu, žánr seriálu, klíčové slovo)
CATEGORIES = {
    "Akční": (28, 10759, None), "Animovaný": (16, 16, None), "Dobrodružný": (12, 10759, None),
    "Dokumentární": (99, 99, None), "Drama": (18, 18, None), "Fantasy": (14, 10765, None),
    "Historický": (36, None, "history"), "Horor": (27, None, "horror"), "Hudební": (10402, None, "music"),
    "Katastrofický": (None, None, "disaster"), "Komedie": (35, 35, None), "Krimi": (80, 80, None),
    "LGBT": (None, None, "lgbt"), "Muzikál": (None, None, "musical"), "Mysteriózní": (9648, 9648, None),
    "Pohádka": (None, None, "fairy tale"), "Psychologický": (None, None, "psychological thriller"),
    "Rodinný": (10751, 10751, None), "Romantika": (10749, None, "romance"), "Sci-Fi": (878, 10765, None),
    "Sportovní": (None, None, "sports"), "Thriller": (53, None, "thriller"), "Válečný": (10752, 10768, None),
    "Western": (37, 37, None), "Životopisný": (None, None, "biography"), "Krátkometrážní": (None, None, "short film"),
    "České": (None, None, None),
}
CONCERT_GENRES = {"Rock": "rock", "Pop": "pop", "Metal": "metal", "Hip-hop": "hip hop",
                  "Elektronická": "electronic music", "Klasika": "classical music", "Jazz": "jazz",
                  "Punk": "punk", "Blues": "blues", "Folk": "folk", "Country": "country music"}

def slug(name):
    ascii_ = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return "-".join(ascii_.lower().split())

def keyword_id(word):
    found = (get("/search/keyword", query=word) or {}).get("results", [])
    return next((k["id"] for k in found if k["name"].lower() == word), None)

def discover(kind, params, limit):
    ids, page = [], 1
    while len(ids) < limit:
        data = get(f"/discover/{kind}", page=page, include_adult="false",
                   sort_by="vote_average.desc", **params)
        ids += [x["id"] for x in data["results"]]
        if page >= data["total_pages"]:
            break
        page += 1
    return ids[:limit]

def queries(kind, name, keywords):
    """Vrátí seznam dotazů (parametry pro /discover) pro jednu kategorii."""
    date = "primary_release_date" if kind == "movie" else "first_air_date"
    movie_genre, tv_genre, word = CATEGORIES[name]
    genre = movie_genre if kind == "movie" else tv_genre
    base = {"vote_count.gte": 50}
    if name == "České":
        base = {"vote_count.gte": 3, "with_origin_country": "CZ|XC"}
        older = dict(base, **{f"{date}.lte": "2014-12-31"})
        return [dict(base, **{f"{date}.gte": f"{y}-01-01", f"{date}.lte": f"{y}-12-31"}) for y in YEARS] + [older]
    if genre:
        base["with_genres"] = genre
    elif word and keywords.get(word):
        base["with_keywords"] = keywords[word]
    else:
        return []
    return [dict(base, **{f"{date}.gte": f"{y}-01-01", f"{date}.lte": f"{y}-12-31"}) for y in YEARS]

def detail(kind, tmdb_id):
    d = get(f"/{kind}/{tmdb_id}", language="en-US", append_to_response="external_ids,translations,keywords")
    if not d:
        return None
    imdb = d.get("imdb_id") or (d.get("external_ids") or {}).get("imdb_id")
    if not imdb:
        return None  # bez IMDb ID by se titul ve Stremiu neotevřel
    cs = next((t["data"] for t in d["translations"]["translations"] if t["iso_639_1"] == "cs"), {})
    title_en = d.get("title") or d.get("name")
    original = d.get("original_title") or d.get("original_name")
    local = cs.get("title") or cs.get("name")
    if not local:
        local = original if d.get("original_language") == "cs" else title_en
    item = {
        "imdb": imdb, "cs": local, "en": title_en,
        "year": int((d.get("release_date") or d.get("first_air_date") or "0")[:4] or 0),
        "rating": round(d.get("vote_average", 0) * 10), "votes": d.get("vote_count", 0),
        "poster": d.get("poster_path"), "plotCs": cs.get("overview") or "", "plotEn": d.get("overview") or "",
    }
    if kind == "movie":
        item["minutes"] = d.get("runtime") or 0
    else:
        item["seasons"] = d.get("number_of_seasons") or 0
        item["minutes"] = (d.get("episode_run_time") or [0])[0]
    kw = d.get("keywords", {})
    item["_kw"] = [k["name"].lower() for k in kw.get("keywords", kw.get("results", []))]
    return item

def write(path, items):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    # vážené řazení: málo hlasů přitahuje hodnocení k 65 %
    m = 20 if path.endswith("ceske.json") or "/concerts/" in path else 200
    items = sorted(items, key=lambda x: -(x["rating"] * x["votes"] + 65 * m) / (x["votes"] + m))
    with open(path, "w", encoding="utf-8") as f:
        json.dump([{k: v for k, v in x.items() if k != "_kw"} for x in items], f,
                  ensure_ascii=False, separators=(",", ":"))

def main(out="data"):
    if not KEY:
        sys.exit("Chybí TMDB_API_KEY.")
    words = {c[2] for c in CATEGORIES.values() if c[2]} | {"concert"}
    keywords = {w: keyword_id(w) for w in sorted(words)}
    print("Nenalezená klíčová slova:", [w for w, i in keywords.items() if not i])
    counts = {}
    with cf.ThreadPoolExecutor(8) as pool:
        for kind in ("movie", "tv"):
            lists = {}
            for name in CATEGORIES:
                qs = queries(kind, name, keywords)
                found = pool.map(lambda q: discover(kind, q, PER_YEAR), qs)
                lists[name] = list(dict.fromkeys(i for ids in found for i in ids))
            unique = list(dict.fromkeys(i for ids in lists.values() for i in ids))
            print(f"{kind}: stahuji podrobnosti k {len(unique)} titulům", flush=True)
            details = dict(zip(unique, pool.map(lambda i: detail(kind, i), unique)))
            for name, ids in lists.items():
                items = [details[i] for i in ids if details[i]]
                write(f"{out}/{kind}/{slug(name)}.json", items)
                counts[f"{kind}/{name}"] = len(items)

        ids = []
        if keywords.get("concert"):
            ids = discover("movie", {"with_keywords": keywords["concert"], "with_genres": 10402, "without_genres": "18|16",
                                     "vote_count.gte": 3}, 2000)
        concerts = [c for c in pool.map(lambda i: detail("movie", i), ids) if c]
        write(f"{out}/concerts/all.json", concerts)
        counts["koncerty/vše"] = len(concerts)
        for name, word in CONCERT_GENRES.items():
            items = [c for c in concerts if any(word in k for k in c["_kw"])]
            write(f"{out}/concerts/{slug(name)}.json", items)
            counts[f"koncerty/{name}"] = len(items)

    with open(f"{out}/version.json", "w", encoding="utf-8") as f:
        json.dump({"updated": NOW.isoformat(), "counts": counts}, f, ensure_ascii=False, indent=1)
    print(json.dumps(counts, ensure_ascii=False, indent=1))
    report(out)

def report(out):
    for name in ["movie/akcni", "movie/ceske", "movie/komedie", "movie/lgbt", "movie/pohadka",
                 "tv/ceske", "concerts/all", "concerts/rock", "concerts/klasika"]:
        with open(f"{out}/{name}.json", encoding="utf-8") as f:
            d = json.load(f)
        print(f"UKAZKA {name}: {len(d)} titulů, bez CZ popisu {sum(not x['plotCs'] for x in d)}, "
              f"od 2020 {sum(x['year'] >= 2020 for x in d)}")
        for x in d[:10]:
            print(f"UKAZKA   {x['rating']}% ({x['votes']}) {x['year']} {x['cs']}")

if __name__ == "__main__":
    main()
