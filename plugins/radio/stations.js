// Станции из коробки. url — прямой поток MP3 или AAC (их понимает плеер приложения), только сайты из "radio" в plugin.json —
// вместе с теми, куда станция перенаправляет (Radio Swiss → livestreaming-node-N.srg-ssr.ch).
// Что играет сейчас, приложение берёт из самого потока (ICY), поле song больше не нужно.
window.GENRES = [
  { id: "lofi", ru: "Lofi", en: "Lofi" },
  { id: "chill", ru: "Chill", en: "Chill" },
  { id: "electro", ru: "Electro", en: "Electro" },
  { id: "synth", ru: "Synthwave", en: "Synthwave" },
  { id: "ambient", ru: "Ambient", en: "Ambient" },
  { id: "classical", ru: "Классика", en: "Classical" },
  { id: "jazz", ru: "Джаз", en: "Jazz" },
  { id: "mix", ru: "Микс", en: "Mix" },
  { id: "phonk", ru: "Phonk", en: "Phonk" }
];
window.STATIONS = [
  { id: "soma-fluid", genre: "lofi", name: "SomaFM Fluid", ru: "Инструментальный хип-хоп, мягкий соул, лёгкий лоу-фай", en: "Instrumental hip-hop, future soul, laid-back lo-fi", url: "https://ice1.somafm.com/fluid-128-mp3", song: "fluid" },
  { id: "soma-groove", genre: "chill", name: "SomaFM Groove Salad", ru: "Даунтемпо и чилаут — самая известная станция SomaFM", en: "Downtempo and chillout — SomaFM’s flagship", url: "https://ice1.somafm.com/groovesalad-128-mp3", song: "groovesalad" },
  { id: "soma-lush", genre: "chill", name: "SomaFM Lush", ru: "Мягкий женский вокал с электронной подложкой", en: "Mellow female vocals with an electronic touch", url: "https://ice1.somafm.com/lush-128-mp3", song: "lush" },
  { id: "soma-beat", genre: "electro", name: "SomaFM Beat Blender", ru: "Электронный бит: от дипхауса до даунтемпо", en: "Electronic beats, deep house to downtempo", url: "https://ice1.somafm.com/beatblender-128-mp3", song: "beatblender" },
  { id: "soma-cliq", genre: "electro", name: "SomaFM cliqhop", ru: "IDM: звоны, щелчки и ритмы", en: "IDM: blips, clicks and beats", url: "https://ice1.somafm.com/cliqhop-256-mp3", song: "cliqhop" },
  { id: "soma-dub", genre: "electro", name: "SomaFM Dub Step Beyond", ru: "Дабстеп, даб и глубокий бас", en: "Dubstep, dub and deep bass", url: "https://ice1.somafm.com/dubstep-256-mp3", song: "dubstep" },
  { id: "night", genre: "synth", name: "Nightride FM", ru: "Синтвейв и аутран, 24/7", en: "Synthwave and outrun, 24/7", url: "https://stream.nightride.fm/nightride.mp3" },
  { id: "night-chill", genre: "synth", name: "Nightride · Chillsynth", ru: "Спокойный синтвейв для вечера", en: "Calm synthwave for the evening", url: "https://stream.nightride.fm/chillsynth.mp3" },
  { id: "night-data", genre: "synth", name: "Nightride · Datawave", ru: "Киберпанк и электронный синтвейв", en: "Cyberpunk and electro synthwave", url: "https://stream.nightride.fm/datawave.mp3" },
  { id: "soma-drone", genre: "ambient", name: "SomaFM Drone Zone", ru: "Атмосферный космический эмбиент", en: "Atmospheric space ambient", url: "https://ice1.somafm.com/dronezone-128-mp3", song: "dronezone" },
  { id: "soma-deep", genre: "ambient", name: "SomaFM Deep Space One", ru: "Глубокий эмбиент и электроника", en: "Deep ambient and experimental electronica", url: "https://ice1.somafm.com/deepspaceone-128-mp3", song: "deepspaceone" },
  { id: "swiss-classic", genre: "classical", name: "Radio Swiss Classic", ru: "Классическая музыка без болтовни", en: "Classical music, hardly any talk", url: "https://stream.srg-ssr.ch/m/rsc_de/mp3_128" },
  { id: "swiss-jazz", genre: "jazz", name: "Radio Swiss Jazz", ru: "Джаз круглые сутки", en: "Jazz around the clock", url: "https://stream.srg-ssr.ch/m/rsj/mp3_128" },
  { id: "rp-main", genre: "mix", name: "Radio Paradise", ru: "Эклектика: рок, электроника, world — без рекламы", en: "Eclectic mix, ad-free", url: "https://stream.radioparadise.com/mp3-192" }
];
