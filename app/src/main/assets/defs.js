'use strict';
const UI = {"films": ["Filmy", "Movies"], "series": ["Seriály", "Series"], "concerts": ["Koncerty", "Concerts"], "demo": ["Ukázková data", "Sample data"], "best": ["Nejlépe hodnocené", "Top rated"], "year": ["Vybrat rok", "Choose year"], "back": ["Zpět", "Back"], "open": ["Otevřít ve Stremiu", "Open in Stremio"], "allC": ["Všechny kategorie", "All categories"], "allG": ["Všechny žánry", "All genres"], "length": ["Délka", "Length"], "older": ["Starší", "Older"], "allY": ["Všechny roky", "All years"], "seasons": ["řady", "seasons"], "film": ["Film", "Movie"], "serie": ["Seriál", "Series"], "concert": ["Koncert", "Concert"], "desc": ["Tady bude český popisek č. {n}. Dvě až tři věty o ději, bez prozrazení konce.", "The English description of title no. {n} goes here. Two or three sentences, no spoilers."], "gdesc": ["Tady bude český popisek záznamu č. {n}: kdo hraje, kde a kdy se natáčel.", "The English description of recording no. {n}: who plays, where and when it was filmed."]};
const NAMES = {"Medvědi": ["Medvědi a daddies", "Bears & Daddies"], "Vše": ["Vše", "All"], "Dospívání": ["Dospívání", "Coming of age"], "Coming out": ["Coming out", "Coming out"], "České": ["České", "Czech"], "Akční": ["Akční", "Action"], "Animovaný": ["Animovaný", "Animation"], "Dobrodružný": ["Dobrodružný", "Adventure"], "Dokumentární": ["Dokumentární", "Documentary"], "Drama": ["Drama", "Drama"], "Fantasy": ["Fantasy", "Fantasy"], "Historický": ["Historický", "History"], "Horor": ["Horor", "Horror"], "Hudební": ["Hudební", "Music"], "Katastrofický": ["Katastrofický", "Disaster"], "Komedie": ["Komedie", "Comedy"], "Krimi": ["Krimi", "Crime"], "LGBT": ["LGBT", "LGBT"], "Muzikál": ["Muzikál", "Musicals"], "Mysteriózní": ["Mysteriózní", "Mystery"], "Pohádka": ["Pohádka", "Fairy tale"], "Psychologický": ["Psychologický", "Psychological"], "Rodinný": ["Rodinný", "Family"], "Romantika": ["Romantika", "Romance"], "Sci-Fi": ["Sci-Fi", "Sci-Fi"], "Sportovní": ["Sportovní", "Sport"], "Thriller": ["Thriller", "Thriller"], "Válečný": ["Válečný", "War"], "Western": ["Western", "Western"], "Životopisný": ["Životopisný", "Biography"], "Krátkometrážní": ["Krátkometrážní", "Short films"], "Rock": ["Rock", "Rock"], "Pop": ["Pop", "Pop"], "Metal": ["Metal", "Metal"], "Hip-hop": ["Hip-hop", "Hip-hop"], "Elektronická": ["Elektronická", "Electronic"], "Klasika": ["Klasika", "Classical"], "Jazz": ["Jazz", "Jazz"], "Punk": ["Punk", "Punk"], "Blues": ["Blues", "Blues"], "Folk": ["Folk", "Folk"], "Country": ["Country", "Country"], "R&B a soul": ["R&B a soul", "R&B & soul"]};
const I = {
boom: 'M12 2l2 6 6-3-3 6 5 2-6 2 2 6-5-4-3 5-1-6-6 1 4-5-4-4 6 1z',
smile: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 14c1 2 2.5 3 4 3s3-1 4-3M9 9h.01M15 9h.01',
heart: 'M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z',
eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
rocket: 'M12 2c4 3 5 8 3 14H9C7 10 8 5 12 2zM9 12l-4 4v4l4-3M15 12l4 4v4l-4-3M12 8h.01M11 19v3M13 19v3',
cat: 'M4 4l5 3h6l5-3v9c0 4-4 7-8 7s-8-3-8-7zM9 12h.01M15 12h.01M11 15h2',
rainbow: 'M3 18a9 9 0 0 1 18 0M7 18a5 5 0 0 1 10 0M11 18a1 1 0 0 1 2 0',
compass: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM16 8l-2.5 5.5L8 16l2.5-5.5z',
camera: 'M3 7h12v10H3zM15 11l6-3v8l-6-3',
mask: 'M5 4h14v8a7 7 0 0 1-14 0zM9 9h.01M15 9h.01M9 15c2-1.5 4-1.5 6 0',
wand: 'M4 20L15 9M17 3v4M15 5h4M20 10v2M19 11h2M9 4v2M8 5h2',
column: 'M4 4h16M5 7h14M7 7v11M12 7v11M17 7v11M4 20h16',
ghost: 'M5 21V10a7 7 0 0 1 14 0v11l-2.5-2-2 2-2.5-2-2.5 2-2-2zM9 10h.01M15 10h.01',
note: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
wave: 'M2 9c3-4 5 4 10 0s7 4 10 0M2 15c3-4 5 4 10 0s7 4 10 0',
search: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM15 15l6 6',
mic: 'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3M8 21h8',
question: 'M8 8a4 4 0 1 1 6 3.5c-1.5 1-2 1.5-2 3.5M12 20h.01',
crown: 'M3 7l5 5 4-8 4 8 5-5-2 12H5z',
spiral: 'M12 12a2 2 0 1 1 2 2 4 4 0 1 1-2-8 6 6 0 1 1-6 8',
home: 'M3 11l9-8 9 8M5 10v11h14V10M10 21v-6h4v6',
cup: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H3c0 3 2 5 4 5M17 6h4c0 3-2 5-4 5M12 14v4M8 21h8M10 18h4',
shield: 'M12 3l8 3v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z',
star: 'M12 3l2.6 5.8 6.4.6-4.8 4.2 1.4 6.4-5.6-3.4L6.4 20l1.4-6.4L3 9.4l6.4-.6z',
person: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c1-4 4-6 8-6s7 2 8 6',
timer: 'M12 6a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 14l3-3M9 2h6M12 2v4',
guitar: 'M14 10l6-6M18 3l3 3M12 9c-2-1-4 0-4 2-3 0-5 2-5 4s3 6 6 6 4-2 4-5c2 0 3-2 2-4zM9 15h.01',
disc: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
head: 'M4 15v-3a8 8 0 0 1 16 0v3M4 14h4v6H4zM16 14h4v6h-4z',
wave2: 'M3 12h2M7 8v8M11 4v16M15 7v10M19 10v4',
flag: 'M5 3v18M5 4h14l-3 4.5 3 4.5H5',
film: 'M4 4h16v16H4zM8 4v16M16 4v16M4 9h4M4 15h4M16 9h4M16 15h4'
};
const names = ['Vše','Romantika','Komedie','Drama','Dospívání','Coming out','Medvědi','Thriller','České','Dokumentární','Životopisný','Historický','Fantasy','Sci-Fi','Horor','Krimi','Hudební','Animovaný','Rodinný','Dobrodružný'];
