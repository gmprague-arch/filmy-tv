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

# vše má na TMDB štítek "gay theme"; název v aplikaci: (žánr filmu, žánr seriálu, další štítek)
CATEGORIES = {
    "Vše": (None, None, None), "Romantika": (10749, None, None), "Komedie": (35, 35, None),
    "Drama": (18, 18, None), "Dospívání": (None, None, "coming of age"), "Coming out": (None, None, "coming out"),
    "Medvědi": (None, None, None), "Thriller": (53, None, None), "České": (None, None, None), "Dokumentární": (99, 99, None),
    "Životopisný": (None, None, "biography"), "Historický": (36, None, None), "Fantasy": (14, 10765, None),
    "Sci-Fi": (878, 10765, None), "Horor": (27, None, None), "Krimi": (80, 80, None), "Hudební": (10402, None, None),
    "Animovaný": (16, 16, None), "Rodinný": (10751, 10751, None), "Dobrodružný": (12, 10759, None),
}

# filmy o medvědech a daddies (jen o dospělých): štítky a ručně vybrané tituly, které štítek mít nemusí
BEAR_WORDS = ["gay bear", "bear community", "bear culture", "daddy bear"]
BEAR_TITLES = {"movie": [("BearCity", 2010), ("BearCity 2: The Proposal", 2012), ("BearCity 3", 2016),
                         ("Bear Nation", 2010), ("Bear Creek", 2017), ("Boystown", 2007),
                         ("Dry Wind", 2020), ("Skeleton Crew", 2019), ("Follow the Protocol", 2022)],
               "tv": [("Where the Bears Are", 2012), ("Bulk: The Series", 2014), ("Daddyhunt: The Serial", 2018)], "short": []}

# sekce pro dospělé: nic o dětech a dospívajících
NOT_BEARS = {"child", "childhood", "coming of age", "teenager", "teenage boy", "boy", "high school"}

def is_bear(x, picked):
    kw = set(x["_kw"])
    if kw & NOT_BEARS or (x["o"] or "").lower() == "cachorro":
        return False
    return picked or bool(kw & {"gay theme", "gay bear"})

def find_title(api, title, year):
    field = "year" if api == "movie" else "first_air_date_year"
    found = (get(f"/search/{api}", query=title, **{field: year}) or {}).get("results", [])
    for x in found:
        if title.lower() in ((x.get(k) or "").lower() for k in ("title", "name", "original_title", "original_name")):
            return x["id"]
    print("Nenalezena přesná shoda na TMDB:", title, year)
    return None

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
    """Dotazy pro jednu kategorii: zvlášť každý rok od 2015 a jeden pro starší."""
    date = "primary_release_date" if kind != "tv" else "first_air_date"
    movie_genre, tv_genre, word = CATEGORIES[name]
    genre = tv_genre if kind == "tv" else movie_genre
    base = {"vote_count.gte": 5, "with_keywords": str(keywords["gay theme"])}
    if kind == "short":
        base["with_runtime.lte"] = 40
        base["with_runtime.gte"] = 1
    elif kind == "movie":
        base["with_runtime.gte"] = 41
    if name == "Medvědi":
        bears = [str(keywords[w]) for w in BEAR_WORDS if keywords.get(w)]
        if not bears:
            return []
        base.update({"vote_count.gte": 0, "with_keywords": "|".join(bears)})
    elif name == "České":
        base.update({"vote_count.gte": 0, "with_origin_country": "CZ|XC"})
    elif genre:
        base["with_genres"] = genre
    elif word:
        if not keywords.get(word):
            return []
        base["with_keywords"] += f",{keywords[word]}"
    elif name != "Vše":
        return []
    years = [dict(base, **{f"{date}.gte": f"{y}-01-01", f"{date}.lte": f"{y}-12-31"}) for y in YEARS]
    return years + [dict(base, **{f"{date}.lte": "2014-12-31"})]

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
        "imdb": imdb, "cs": local, "en": title_en, "o": original,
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
    m = 20  # vážené řazení: málo hlasů přitahuje hodnocení k 65 %
    items = sorted(items, key=lambda x: -(x["rating"] * x["votes"] + 65 * m) / (x["votes"] + m))
    with open(path, "w", encoding="utf-8") as f:
        json.dump([{k: v for k, v in x.items() if k != "_kw"} for x in items], f,
                  ensure_ascii=False, separators=(",", ":"))

def main(out="data"):
    if not KEY:
        sys.exit("Chybí TMDB_API_KEY.")
    words = {c[2] for c in CATEGORIES.values() if c[2]} | {"gay theme"} | set(BEAR_WORDS)
    keywords = {w: keyword_id(w) for w in sorted(words)}
    if not keywords["gay theme"]:
        sys.exit("TMDB nenašlo štítek gay theme.")
    counts = {}
    with cf.ThreadPoolExecutor(8) as pool:
        for kind in ("movie", "tv", "short"):
            api = "tv" if kind == "tv" else "movie"
            lists = {}
            for name in CATEGORIES:
                found = pool.map(lambda q: discover(api, q, PER_YEAR), queries(kind, name, keywords))
                ids = [i for part in found for i in part]
                if name == "Medvědi":
                    ids += [i for i in (find_title(api, *t) for t in BEAR_TITLES[kind]) if i]
                    print("Štítky pro medvědy:", [w for w in BEAR_WORDS if keywords.get(w)])
                lists[name] = list(dict.fromkeys(ids))
                if name == "Medvědi":
                    picked = set(ids[sum(map(len, found)):])
            unique = list(dict.fromkeys(i for ids in lists.values() for i in ids))
            print(f"{kind}: stahuji podrobnosti k {len(unique)} titulům", flush=True)
            details = dict(zip(unique, pool.map(lambda i: detail(api, i), unique)))
            for name, ids in lists.items():
                items = [details[i] for i in ids if details[i]]
                if name == "Medvědi":
                    items = [details[i] for i in ids if details[i] and is_bear(details[i], i in picked)]
                    print("Medvědi:", ", ".join(f"{x['en']} ({x['year']})" for x in items))
                write(f"{out}/{kind}/{slug(name)}.json", items)
                counts[f"{kind}/{name}"] = len(items)
    with open(f"{out}/version.json", "w", encoding="utf-8") as f:
        json.dump({"updated": NOW.isoformat(), "counts": counts}, f, ensure_ascii=False, indent=1)
    print(json.dumps(counts, ensure_ascii=False, indent=1))

if __name__ == "__main__":
    main(*sys.argv[1:2])
