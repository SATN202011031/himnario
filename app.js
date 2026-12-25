
// ======================================
// TELEMETRIA Y ESTADISTICAS
// ======================================
function logUserAction(action, details = {}) {
    if (location.hostname.endsWith('github.io')) return;
    // Solo registrar en la version web (PHP), en app Android fallara silenciosamente
    try {
        fetch('telemetry.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action, details })
        }).catch(() => {});
    } catch (e) {}
}
// Referencias a elementos
const viewMenu = document.getElementById('view-menu');
const viewSearch = document.getElementById('view-search');
const viewHymn = document.getElementById('view-hymn');
const searchInput = document.getElementById('searchInput');
const hymnList = document.getElementById('hymnList');
const searchTitle = document.getElementById('searchTitle');
const loadingEl = document.getElementById('loading');
const langToggleBtn = document.getElementById('langToggle');

const hymnTitleEl = document.getElementById('hymnTitle');
const hymnThemeEl = document.getElementById('hymnTheme');
const hymnContentEl = document.getElementById('hymnContent');

// Estado
let currentCategory = '';
let currentDataES = [];
let currentDataEN = [];
let currentData = [];
let currentHymnNumber = 0;
let isEnglish = false;

// Nombres de categorías
const categoryNames = {
    'himnario': 'Himnario (Nuevos)',
    'indice': 'Índice de Temas',
    'nueva_era': 'Nueva Era',
    'antiguos': 'Cantos Antiguos'
};

// Inicializar
function init() {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (prefersDark) {
        document.documentElement.setAttribute('data-theme', 'dark');
    }

    searchInput.addEventListener('input', (e) => {
        const q = e.target.value;
        renderSearchList(q);
        if (q.length >= 3) saveSearchToHistory(q);
    });
    
    langToggleBtn.addEventListener('click', () => {
        isEnglish = !isEnglish;
        langToggleBtn.textContent = isEnglish ? 'Ver en Español' : 'Ver en Inglés';
        // Refrescar el himno actual
        const dataSet = isEnglish ? currentDataEN : currentDataES;
        const hymn = dataSet.find(h => h.number === currentHymnNumber);
        if (hymn) {
            renderHymnContent(hymn);
        }
    });

    const bibleSearchInput = document.getElementById('bibleSearchInput');
    if (bibleSearchInput) {
        bibleSearchInput.addEventListener('input', (e) => {
            renderBibleBooks(e.target.value);
        });
    }
}

function showView(viewId) {
    document.querySelectorAll('.view').forEach(el => el.classList.remove('active'));
    document.getElementById(viewId).classList.add('active');
    
    // Cambiar recomendacion al volver al home
    if (viewId === 'view-menu' && typeof refreshRecommendationOnHome === 'function') {
        refreshRecommendationOnHome();
    }
}

function goBack(toView) {
    showView(toView);
    if(toView === 'view-menu') {
        searchInput.value = '';
        const bibleSearchInput = document.getElementById('bibleSearchInput');
        if(bibleSearchInput) bibleSearchInput.value = '';
    }
}

async function loadData(category) {
    let baseName = category;
    if(category === 'himnario' || category === 'indice') baseName = 'nuevos';
    
    try {
        const [resES, resEN] = await Promise.all([
            fetch(`data/${baseName}_es.json`).then(r => r.json().catch(() => [])),
            fetch(`data/${baseName}_en.json`).then(r => r.json().catch(() => []))
        ]);
        currentDataES = resES;
        currentDataEN = resEN;
        currentData = currentDataES; // Por defecto español
    } catch(err) {
        console.error("Error loading data:", err);
        currentDataES = [];
        currentDataEN = [];
        currentData = [];
    }
}

async function openSearch(category) {
    currentCategory = category;
    searchTitle.textContent = categoryNames[category] || (category === 'indice' ? 'Índice de Temas' : 'Buscar alabanzas');
    
    hymnList.innerHTML = '';
    loadingEl.style.display = 'block';
    
    // Si es indice, cargamos el container normal de search, pero escondemos el input
    const searchBar = document.getElementById('searchBarContainer');
    if (searchBar) {
        searchBar.style.display = category === 'indice' ? 'none' : 'block';
    }
    
    showView('view-search');
    await loadData(category);
    loadingEl.style.display = 'none';
    
    if (category === 'indice') {
        renderIndiceThemes();
    } else {
        renderSearchList('');
        setTimeout(() => searchInput.focus(), 100);
    }
}

function renderIndiceThemes() {
    hymnList.innerHTML = '';
    if (!currentData || currentData.length === 0) return;
    
    // Extract unique themes
    const themes = [...new Set(currentData.map(h => h.theme || 'OTROS'))].sort();
    
    themes.forEach(theme => {
        const div = document.createElement('div');
        div.className = 'hymn-list-item';
        div.innerHTML = `<strong>${theme}</strong>`;
        div.onclick = () => renderIndiceHymns(theme);
        hymnList.appendChild(div);
    });
}

function renderIndiceHymns(theme) {
    hymnList.innerHTML = '';
    
    // Botón para regresar a temas
    const backDiv = document.createElement('div');
    backDiv.className = 'hymn-list-item';
    backDiv.innerHTML = `<strong>⬅ Volver a Temas</strong>`;
    backDiv.onclick = () => renderIndiceThemes();
    backDiv.style.backgroundColor = 'var(--coro-bg)';
    hymnList.appendChild(backDiv);
    
    const filtered = currentData.filter(h => (h.theme || 'OTROS') === theme);
    filtered.forEach(hymn => {
        const div = document.createElement('div');
        div.className = 'hymn-list-item';
        div.textContent = `${hymn.number}. ${hymn.title}`;
        div.onclick = () => openHymn(hymn.number);
        hymnList.appendChild(div);
    });
}

function renderSearchList(query) {
    hymnList.innerHTML = '';
    
    if (!currentData || currentData.length === 0) {
        hymnList.innerHTML = '<div style="padding: 2rem; text-align: center; color: var(--text-muted);">No hay himnos cargados en esta sección. Asegúrate de haber subido el archivo correspondiente con datos.</div>';
        return;
    }

    const q = query.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

    const filtered = currentData.filter(hymn => {
        // Normalizar título y número para búsqueda sin acentos
        const titleNumber = `${hymn.number} ${hymn.title}`.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        
        // Búsqueda por número o título
        if (titleNumber.includes(q)) return true;
        
        // Búsqueda por fragmento de letra
        if (hymn.lyrics) {
            return hymn.lyrics.some(block => {
                const blockText = block.text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
                return blockText.includes(q);
            });
        }
        return false;
    });

    if (filtered.length === 0) {
        hymnList.innerHTML = '<div style="padding: 2rem; text-align: center; color: var(--text-muted);">No se encontraron alabanzas con esa búsqueda.</div>';
        return;
    }

    filtered.forEach(hymn => {
        const div = document.createElement('div');
        div.className = 'hymn-list-item';
        div.textContent = `${hymn.number}. ${hymn.title}`;
        div.onclick = () => openHymn(hymn.number);
        hymnList.appendChild(div);
    });
}

function openHymn(number, fromFavorites = false) {
    currentHymnNumber = number;
    logUserAction('view_hymn', { cat: currentCategory, num: number });
    isEnglish = false;
    langToggleBtn.textContent = 'Ver en Inglés';
    
    // Update back button
    const btnBack = document.getElementById('btnHymnBack');
    if (btnBack) {
        btnBack.onclick = () => {
            if (fromFavorites) goBack('view-favorites');
            else if (currentCategory === 'indice') {
                showView('view-search'); // Ya esta ahi, pero por si acaso
                // No llamamos openSearch porque reiniciaría el tema
            } else {
                goBack('view-search');
            }
        };
    }
    
    // Mostrar u ocultar botón de idioma
    const hasEnglish = currentDataEN && currentDataEN.some(h => h.number === number);
    langToggleBtn.style.display = hasEnglish ? 'inline-block' : 'none';
    
    const hymn = currentDataES.find(h => h.number === number);
    if(hymn) {
        const titleText = `${hymn.number}. ${hymn.title}`;
        renderHymnContent(hymn);
        updateHymnFavButton(titleText);
        showView('view-hymn');
        window.scrollTo(0, 0);
    }
}

function renderHymnContent(hymn) {
    hymnTitleEl.textContent = `${hymn.number}. ${hymn.title}`;
    hymnThemeEl.textContent = hymn.theme ? hymn.theme : 'ALABANZA';
    
    let html = '';
    hymn.lyrics.forEach(block => {
        const textWithBreaks = block.text.replace(/\n/g, '<br>');

        if (block.type === 'coro') {
            html += `
                <div class="coro-block">
                    <span class="coro-label">CORO</span>
                    ${textWithBreaks}
                </div>
            `;
        } else {
            html += `
                <div class="estrofa-block">
                    <span class="estrofa-number">${block.number}</span>
                    ${textWithBreaks}
                </div>
            `;
        }
    });
    hymnContentEl.innerHTML = html;
}

// LÓGICA DE LA BIBLIA
let bibleData = null;
let currentBook = null;
let currentTestament = 'old';

function switchTestament(testament) {
    currentTestament = testament;
    
    document.getElementById('tab-old').classList.remove('active');
    document.getElementById('tab-new').classList.remove('active');
    document.getElementById(`tab-${testament}`).classList.add('active');
    
    renderBibleBooks(document.getElementById('bibleSearchInput').value || '');
}

async function openBible() {
    showView('view-bible-books');
    const bibleLoading = document.getElementById('bibleLoading');
    const bibleBookList = document.getElementById('bibleBookList');
    
    if (!bibleData) {
        bibleBookList.innerHTML = '';
        bibleLoading.style.display = 'block';
        try {
            const res = await fetch('data/biblia_rv1964_es.json');
            const json = await res.json();
            bibleData = json.books || json; // Support both {books: [...]} and [...] format
        } catch (e) {
            console.error(e);
            bibleLoading.style.display = 'none';
            bibleBookList.innerHTML = '<div style="padding: 2rem; text-align: center; color: var(--text-muted);">No se encontró el archivo biblia_rv1964_es.json en la carpeta data/ o el formato es incorrecto.</div>';
            return;
        }
    }
    
    bibleLoading.style.display = 'none';
    renderBibleBooks('');
}

function renderBibleBooks(query) {
    const bibleBookList = document.getElementById('bibleBookList');
    if (!bibleData || !Array.isArray(bibleData)) return;
    
    bibleBookList.innerHTML = '';
    const q = query.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    
    if (!q) {
        // Show books for current testament
        const filtered = bibleData.filter(book => {
            const testament = (book.testament || (bibleData.indexOf(book) < 39 ? 'old' : 'new')).toLowerCase();
            return testament === currentTestament;
        });
        
        filtered.forEach((book) => {
            const title = book.book || book.name;
            const div = document.createElement('div');
            div.className = 'hymn-list-item';
            div.textContent = title;
            div.onclick = () => openBibleBook(bibleData.indexOf(book));
            bibleBookList.appendChild(div);
        });
        return;
    }

    // Try parsing as reference: "Lucas 2 5" or "1 Juan 3"
    // Allows space, colon, dot, or 'v' as separators
    const refMatch = q.match(/^([1-3]?\s*[a-z\s]+?)\s+(\d+)(?:[:\.\sv]+(\d+))?$/);
    if (refMatch) {
        const bookNameQuery = refMatch[1].trim();
        const chapterNum = parseInt(refMatch[2], 10);
        const verseNum = refMatch[3] ? parseInt(refMatch[3], 10) : null;
        
        const bookIndex = bibleData.findIndex(b => {
            const bName = (b.book || b.name || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            return bName === bookNameQuery || bName.startsWith(bookNameQuery);
        });
        
        if (bookIndex !== -1) {
            const book = bibleData[bookIndex];
            if (chapterNum > 0 && chapterNum <= book.chapters.length) {
                const title = book.book || book.name;
                const div = document.createElement('div');
                div.className = 'hymn-list-item';
                div.innerHTML = `<strong style="color:var(--primary-color)">👉 Ir a ${title} ${chapterNum}${verseNum ? ':' + verseNum : ''}</strong>`;
                div.onclick = () => {
                    openBibleBook(bookIndex);
                    openBibleChapter(chapterNum - 1, verseNum ? verseNum - 1 : null, true);
                };
                bibleBookList.appendChild(div);
            }
        }
    }

    // Deep search (Concordancia)
    let results = [];
    
    // Books matching
    bibleData.forEach((book, bIndex) => {
        const title = (book.book || book.name || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        if (title.includes(q)) {
            results.push({ type: 'book', bookIndex: bIndex, text: book.book || book.name });
        }
    });

    // Verses matching
    if (q.length > 2) {
        // limit to first 100 matching verses to prevent UI freeze
        let matchCount = 0;
        for (let bIndex = 0; bIndex < bibleData.length; bIndex++) {
            if (matchCount > 100) break;
            const book = bibleData[bIndex];
            const title = book.book || book.name;
            for (let cIndex = 0; cIndex < book.chapters.length; cIndex++) {
                if (matchCount > 100) break;
                const chapter = book.chapters[cIndex];
                for (let vIndex = 0; vIndex < chapter.length; vIndex++) {
                    const verse = chapter[vIndex];
                    const verseText = verse.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
                    if (verseText.includes(q)) {
                        const regex = new RegExp(`(${query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
                        const highlighted = verse.replace(regex, '<span style="background-color:rgba(255,193,7,0.4);font-weight:bold">$1</span>');
                        
                        results.push({ 
                            type: 'verse', 
                            bookIndex: bIndex, 
                            cIndex: cIndex,
                            vIndex: vIndex,
                            title: `${title} ${cIndex + 1}:${vIndex + 1}`,
                            text: highlighted
                        });
                        matchCount++;
                    }
                }
            }
        }
    }

    if (results.length === 0 && bibleBookList.innerHTML === '') {
        bibleBookList.innerHTML = '<div style="padding: 2rem; text-align: center; color: var(--text-muted);">No se encontraron coincidencias.</div>';
        return;
    }
    
    results.forEach(res => {
        const div = document.createElement('div');
        div.className = 'hymn-list-item';
        if (res.type === 'book') {
            div.innerHTML = `<strong>📖 Libro: ${res.text}</strong>`;
            div.onclick = () => openBibleBook(res.bookIndex);
        } else {
            div.innerHTML = `<strong style="color:var(--primary-color)">${res.title}</strong><br><span style="font-size:0.9em;color:var(--text-muted);display:block;margin-top:0.3rem;line-height:1.4">${res.text}</span>`;
            div.onclick = () => {
                openBibleBook(res.bookIndex);
                openBibleChapter(res.cIndex, res.vIndex, true);
            };
        }
        bibleBookList.appendChild(div);
    });
}

function openBibleBook(index) {
    currentBook = bibleData[index];
    const title = currentBook.book || currentBook.name;
    logUserAction('view_bible', { book: title });
    document.getElementById('bibleBookTitle').textContent = title;
    
    const chapterList = document.getElementById('bibleChapterList');
    chapterList.innerHTML = '';
    
    currentBook.chapters.forEach((chapter, cIndex) => {
        const div = document.createElement('div');
        div.className = 'chapter-item';
        div.textContent = cIndex + 1;
        div.onclick = () => openBibleChapter(cIndex, null, false);
        chapterList.appendChild(div);
    });
    
    showView('view-bible-chapters');
    window.scrollTo(0, 0);
}

function openBibleChapter(chapterIndex, targetVerse = null, fromSearch = false) {
    const title = currentBook.book || currentBook.name;
    logUserAction('view_bible', { book: title, chapter: chapterIndex + 1 });
    document.getElementById('bibleReadTitle').textContent = `${title} ${chapterIndex + 1}`;
    
    // Update back button logic dynamically
    const btnBack = document.getElementById('btnBibleReadBack');
    if (btnBack) {
        btnBack.onclick = () => goBack(fromSearch ? 'view-bible-books' : 'view-bible-chapters');
    }
    
    const readContent = document.getElementById('bibleReadContent');
    readContent.innerHTML = '';
    
    const chapter = currentBook.chapters[chapterIndex];
    chapter.forEach((verse, vIndex) => {
        const p = document.createElement('p');
        p.className = 'verse';
        p.id = `verse-${vIndex}`;
        
        const refStr = `${title} ${chapterIndex + 1}:${vIndex + 1}`;
        const isFav = favorites.bible.some(f => f.reference === refStr);
        
        let heartIcon = isFav ? '<svg viewBox="0 0 24 24" width="16" height="16" style="vertical-align:middle;margin-right:5px;" stroke="currentColor" stroke-width="2" fill="var(--primary-color)"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>' : '';

        const isRange = targetVerse !== null && typeof targetVerse === 'object';
        const isHighlighted = isRange
            ? (vIndex >= targetVerse.from && vIndex <= targetVerse.to)
            : (targetVerse !== null && targetVerse === vIndex);
        if (isHighlighted) {
            p.style.backgroundColor = 'rgba(255, 193, 7, 0.2)';
            p.style.padding = '0.5rem';
            p.style.borderRadius = '5px';
            p.style.borderLeft = '4px solid #ffc107';
        }
        
        p.innerHTML = `${heartIcon}<span class="verse-num">${vIndex + 1}</span>${verse}`;
        
        // Long press logic
        let pressTimer;
        const startPress = (e) => {
            pressTimer = setTimeout(() => {
                toggleBibleFav(title, chapterIndex, vIndex, verse);
            }, 600); // 600ms long press
        };
        const endPress = () => {
            clearTimeout(pressTimer);
        };
        
        p.addEventListener('touchstart', startPress);
        p.addEventListener('touchend', endPress);
        p.addEventListener('mousedown', startPress);
        p.addEventListener('mouseup', endPress);
        p.addEventListener('mouseleave', endPress);
        
        readContent.appendChild(p);
    });
    
    showView('view-bible-read');
    
    if (targetVerse !== null) {
        setTimeout(() => {
            const verseEl = document.getElementById(`verse-${targetVerse}`);
            if (verseEl) {
                verseEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }, 100);
    } else {
        window.scrollTo(0, 0);
    }
}

function toggleBibleFav(bookName, chapterIndex, verseIndex, text) {
    const refStr = `${bookName} ${chapterIndex + 1}:${verseIndex + 1}`;
    const idx = favorites.bible.findIndex(f => f.reference === refStr);
    
    if (idx === -1) {
        favorites.bible.push({
            reference: refStr,
            bookIndex: bibleData.findIndex(b => (b.book || b.name) === bookName),
            cIndex: chapterIndex,
            vIndex: verseIndex,
            text: text
        });
        showToast("Versículo guardado ❤️");
    } else {
        favorites.bible.splice(idx, 1);
        showToast("Versículo eliminado 🤍");
    }
    saveFavorites();
    // Re-render current chapter to show/hide heart
    openBibleChapter(chapterIndex, null, false);
}

init();

// LÓGICA DE FAVORITOS
let favorites = JSON.parse(localStorage.getItem("himnario_favs")) || { hymns: [], bible: [] };
let currentFavTab = "hymns";

function saveFavorites() {
    localStorage.setItem("himnario_favs", JSON.stringify(favorites));
}

function showToast(msg) {
    const toast = document.getElementById("toast");
    toast.textContent = msg;
    toast.style.display = "block";
    setTimeout(() => { toast.style.display = "none"; }, 2500);
}

function toggleHymnFav() {
    const hymnTitle = document.getElementById("hymnTitle").textContent;
    
    const index = favorites.hymns.findIndex(h => h.title === hymnTitle);
    if (index === -1) {
        // Save
        favorites.hymns.push({
            title: hymnTitle,
            number: currentHymnNumber,
            category: currentCategory
        });
        showToast("Himno guardado en favoritos");
    } else {
        favorites.hymns.splice(index, 1);
        showToast("Himno eliminado de favoritos");
    }
    saveFavorites();
    updateHymnFavButton(hymnTitle);
}

function updateHymnFavButton(title) {
    const btn = document.getElementById("btnHymnFav");
    if (!btn) return;
    const isFav = favorites.hymns.some(h => h.title === title);
    if (isFav) {
        btn.innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" stroke-width="2" fill="var(--primary-color)" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>`;
    } else {
        btn.innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>`;
    }
}

function openFavorites() {
    showView("view-favorites");
    renderFavorites();
}

function switchFavTab(tab) {
    currentFavTab = tab;
    document.getElementById("tab-fav-hymns").classList.remove("active");
    document.getElementById("tab-fav-bible").classList.remove("active");
    document.getElementById(`tab-fav-${tab}`).classList.add("active");
    renderFavorites();
}

function renderFavorites() {
    const list = document.getElementById("favList");
    list.innerHTML = "";
    
    if (currentFavTab === "hymns") {
        if (favorites.hymns.length === 0) {
            list.innerHTML = "<div style=\"padding: 2rem; text-align: center; color: var(--text-muted);\">No tienes himnos guardados.</div>";
            return;
        }
        
        favorites.hymns.forEach(fav => {
            const div = document.createElement("div");
            div.className = "hymn-list-item";
            div.innerHTML = `<strong>${fav.title}</strong> <span style="font-size:0.8em;color:var(--text-muted)">(${fav.category})</span>`;
            div.onclick = async () => {
                await loadData(fav.category);
                openHymn(fav.number, true);
            };
            list.appendChild(div);
        });
    } else {
        if (favorites.bible.length === 0) {
            list.innerHTML = "<div style=\"padding: 2rem; text-align: center; color: var(--text-muted);\">No tienes versículos guardados.</div>";
            return;
        }
        
        favorites.bible.forEach(fav => {
            const div = document.createElement("div");
            div.className = "hymn-list-item";
            div.innerHTML = `<strong style="color:var(--primary-color)">${fav.reference}</strong><br><span style="font-size:0.9em;color:var(--text-muted);display:block;margin-top:0.3rem;line-height:1.4">${fav.text}</span>`;
            div.onclick = async () => {
                if(!bibleData) {
                    const res = await fetch("data/biblia_rv1964_es.json");
                    const json = await res.json();
                    bibleData = json.books || json;
                }
                openBibleBook(fav.bookIndex);
                openBibleChapter(fav.cIndex, fav.vIndex);
            };
            list.appendChild(div);
        });
    }
}



// LOGICA DE CONFIGURACION
const savedSettings = JSON.parse(localStorage.getItem('himnario_config')) || {
    darkMode: false,
    themeColor: '#2a9d8f',
    fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
    fontSize: 16
};

function getContrastYIQ(hexcolor){
    hexcolor = hexcolor.replace("#", "");
    if(hexcolor.length === 3) {
        hexcolor = hexcolor.split('').map(c => c + c).join('');
    }
    var r = parseInt(hexcolor.substr(0,2),16);
    var g = parseInt(hexcolor.substr(2,2),16);
    var b = parseInt(hexcolor.substr(4,2),16);
    var yiq = ((r*299)+(g*587)+(b*114))/1000;
    return yiq >= 128 ? 'light' : 'dark';
}

function applySettings(config) {
    document.body.removeAttribute('data-theme');
    document.documentElement.style.setProperty('--primary-color', config.themeColor);
    
    // Dynamic text color for headers based on background contrast
    const brightness = getContrastYIQ(config.themeColor);
    if(brightness === 'light') {
        // Light background -> Dark text
        document.documentElement.style.setProperty('--header-text-color', '#1a1a1a');
        document.documentElement.style.setProperty('--header-text-muted', 'rgba(0,0,0,0.6)');
        document.documentElement.style.setProperty('--header-btn-bg', 'rgba(0,0,0,0.05)');
        document.documentElement.style.setProperty('--header-btn-border', 'rgba(0,0,0,0.2)');
        document.documentElement.style.setProperty('--header-recommend-border', 'rgba(0,0,0,0.3)');
    } else {
        // Dark background -> Light text
        document.documentElement.style.setProperty('--header-text-color', '#ffffff');
        document.documentElement.style.setProperty('--header-text-muted', 'rgba(255,255,255,0.85)');
        document.documentElement.style.setProperty('--header-btn-bg', 'rgba(255,255,255,0.2)');
        document.documentElement.style.setProperty('--header-btn-border', 'rgba(255,255,255,0.4)');
        document.documentElement.style.setProperty('--header-recommend-border', 'rgba(255,255,255,0.5)');
    }

    document.documentElement.style.setProperty('--font-family', config.fontFamily);
    document.documentElement.style.setProperty('--base-font-size', config.fontSize + 'px');
}

function openSettings() {
    showView('view-settings');
    document.getElementById('selectFont').value = savedSettings.fontFamily;
    document.getElementById('sliderFontSize').value = savedSettings.fontSize;
    document.getElementById('fontSizeValue').textContent = savedSettings.fontSize + ' px';
    
    document.querySelectorAll('.color-circle').forEach(c => {
        if (c.dataset.color === savedSettings.themeColor) {
            c.classList.add('active');
        } else {
            c.classList.remove('active');
        }
    });
}

function setupSettings() {
    const toggleDarkMode = document.getElementById('toggleDarkMode');
    if (toggleDarkMode) {
        toggleDarkMode.addEventListener('change', (e) => {
            savedSettings.darkMode = e.target.checked;
            applyAndSaveSettings();
        });
    }
    
    document.querySelectorAll('.color-circle').forEach(c => {
        c.addEventListener('click', (e) => {
            savedSettings.themeColor = e.currentTarget.dataset.color;
            openSettings();
            applyAndSaveSettings();
        });
    });
    
    const selectFont = document.getElementById('selectFont');
    if(selectFont) {
        selectFont.addEventListener('change', (e) => {
            savedSettings.fontFamily = e.target.value;
            applyAndSaveSettings();
        });
    }
    
    const sliderFontSize = document.getElementById('sliderFontSize');
    if(sliderFontSize) {
        sliderFontSize.addEventListener('input', (e) => {
            savedSettings.fontSize = e.target.value;
            document.getElementById('fontSizeValue').textContent = savedSettings.fontSize + ' px';
            applyAndSaveSettings();
        });
    }
}

function applyAndSaveSettings() {
    localStorage.setItem('himnario_config', JSON.stringify(savedSettings));
    applySettings(savedSettings);
}

applySettings(savedSettings);
setupSettings();


// === MODO OSCURO ===
function toggleDarkMode() {
    const isDark = document.body.classList.toggle('dark-mode');
    localStorage.setItem('dark_mode', isDark ? '1' : '0');
    document.getElementById('icon-moon').style.display = isDark ? 'none' : 'block';
    document.getElementById('icon-sun').style.display = isDark ? 'block' : 'none';
}

// Aplicar modo guardado al cargar
(function() {
    const saved = localStorage.getItem('dark_mode');
    if (saved === '1') {
        document.body.classList.add('dark-mode');
        const moon = document.getElementById('icon-moon');
        const sun = document.getElementById('icon-sun');
        if (moon) moon.style.display = 'none';
        if (sun) sun.style.display = 'block';
    }
})();

// Color aleatorio de paleta completa
function pickRandomColor() {
    const palette = [
        '#e63946','#f4a261','#e9c46a','#2a9d8f','#264653',
        '#8338ec','#3a86ff','#ff006e','#ffbe0b','#06d6a0',
        '#ef476f','#ffd166','#118ab2','#073b4c','#9b2226',
        '#ae2012','#bb3e03','#ca6702','#ee9b00','#94d2bd',
        '#0a9396','#005f73','#001219','#7400b8','#6930c3',
        '#5e60ce','#5390d9','#4ea8de','#48cae4','#00b4d8',
        '#ff4d6d','#ff758f','#c77dff','#e0aaff','#10002b'
    ];
    const color = palette[Math.floor(Math.random() * palette.length)];
    savedSettings.themeColor = color;
    applyAndSaveSettings();
    // Actualizar la UI del boton arcoiris visualmente
    openSettings();
}

// Selector de color personalizado
function applyCustomColor(color) {
    savedSettings.themeColor = color;
    // Actualizar el fondo del circulo personalizado para mostrar el color elegido
    const circle = document.getElementById('circleCustom');
    if (circle) circle.style.background = color;
    applyAndSaveSettings();
}





// ================================================
// SISTEMA DE RECOMENDACIONES INTELIGENTE v5
// Motor de preferencias guardado en el dispositivo
// ================================================

const CATALOGO = [
    // HIMNOS: estrofaIdx = estrofa a mostrar (0=primera)
    { id:'h1',  tipo:'himno', cat:'himnario',  num:1,  estrofaIdx:0,
      titulo:'Sublime Gracia',
      fragmento:'"Sublime gracia del Señor\nque a un infeliz salvó;\nfui ciego mas hoy puedo ver,\nperdido y Él me halló."',
      tags:['gracia','perdon','salvacion','misericordia','amor'] },

    { id:'h2',  tipo:'himno', cat:'himnario',  num:2,  estrofaIdx:0,
      titulo:'Santo, Santo, Santo',
      fragmento:'"¡Santo, santo, santo! Señor omnipotente,\nsiempre el labio mío loores te dará;\n¡Santo, santo, santo! te adoro reverente,\nDios en tres personas, bendita Trinidad."',
      tags:['adoracion','trinidad','santo','dios','alabanza'] },

    { id:'h3',  tipo:'himno', cat:'himnario',  num:3,  estrofaIdx:0,
      titulo:'Cuán Grande Es Él',
      fragmento:'"Cuando contemplo el cielo azul,\nlas obras que hiciste, Señor;\nlas estrellas, el sol, la luna,\nentonces digo: ¡Cuán grande es Él!"',
      tags:['alabanza','grandeza','creacion','majestad','adoracion'] },

    { id:'h4',  tipo:'himno', cat:'himnario',  num:8,  estrofaIdx:0,
      titulo:'Firmes y Adelante',
      fragmento:'"Firmes y adelante, huestes de la fe,\nsin temor alguno, que Jesús nos ve.\nJefe soberano, Cristo al frente va,\ny la regia enseña, trémola ya."',
      tags:['fe','valor','perseverancia','adelante','fortaleza'] },

    { id:'h5',  tipo:'himno', cat:'himnario',  num:30, estrofaIdx:0,
      titulo:'No Te Dé Temor',
      fragmento:'"No te dé temor el mundo,\nni su vano poderío;\nsi en la prueba estás, confía\nen Jesucristo que es el tuyo."',
      tags:['temor','miedo','fortaleza','consuelo','prueba','fe'] },

    { id:'h6',  tipo:'himno', cat:'himnario',  num:45, estrofaIdx:0,
      titulo:'En la Presencia del Señor',
      fragmento:'"Estar en tu presencia, oh Dios,\nes lo que anhela mi alma;\nes descansar en tu amor,\nescuchar tu voz que calma."',
      tags:['paz','quietud','presencia','oracion','descanso','amor'] },

    { id:'h7',  tipo:'himno', cat:'nueva_era', num:1,  estrofaIdx:0,
      titulo:'Señor Cuán Bueno Eres',
      fragmento:'"Señor, cuán bueno eres,\ncuánto me has amado;\nen ti confío siempre,\nen ti soy levantado."',
      tags:['bondad','amor','alabanza','gratitud','confianza'] },

    // BIBLIA: verIdx/verIdxEnd = rango 0-based
    { id:'b1', tipo:'biblia', libroIdx:18, capIdx:22, verIdx:0, verIdxEnd:5,
      titulo:'Salmos 23:1-6',
      fragmento:'"Jehová es mi pastor; nada me faltará.\nEn lugares de delicados pastos me hará descansar;\njunto a aguas de reposo me pastoreará.\nConfortará mi alma."',
      tags:['paz','confianza','pastor','descanso','cuidado','amor'] },

    { id:'b2', tipo:'biblia', libroIdx:18, capIdx:90, verIdx:0, verIdxEnd:3,
      titulo:'Salmos 91:1-4',
      fragmento:'"El que habita al abrigo del Altísimo\nmorará bajo la sombra del Omnipotente.\nDiré yo a Jehová: Esperanza mía y castillo mío;\nmi Dios, en quien confiaré."',
      tags:['proteccion','refugio','miedo','seguridad','fe','confianza'] },

    { id:'b3', tipo:'biblia', libroIdx:18, capIdx:99, verIdx:0, verIdxEnd:2,
      titulo:'Salmos 100:1-3',
      fragmento:'"Cantad alegres a Dios, habitantes de toda la tierra.\nServid a Jehová con alegría;\nvenid ante su presencia con regocijo."',
      tags:['alegria','alabanza','adoracion','gozo','celebracion'] },

    { id:'b4', tipo:'biblia', libroIdx:42, capIdx:2,  verIdx:15, verIdxEnd:15,
      titulo:'Juan 3:16',
      fragmento:'"Porque de tal manera amó Dios al mundo,\nque ha dado a su Hijo unigénito,\npara que todo aquel que en él cree\nno se pierda, mas tenga vida eterna."',
      tags:['amor','salvacion','fe','eterno','dios','gracia'] },

    { id:'b5', tipo:'biblia', libroIdx:42, capIdx:13, verIdx:26, verIdxEnd:27,
      titulo:'Juan 14:27-28',
      fragmento:'"La paz os dejo, mi paz os doy;\nyo no os la doy como el mundo la da.\nNo se turbe vuestro corazón,\nni tenga miedo."',
      tags:['paz','consuelo','tranquilidad','miedo','espiritu','amor'] },

    { id:'b6', tipo:'biblia', libroIdx:44, capIdx:7,  verIdx:27, verIdxEnd:27,
      titulo:'Romanos 8:28',
      fragmento:'"Y sabemos que a los que aman a Dios,\ntodas las cosas les ayudan a bien,\nesto es, a los que conforme a su propósito son llamados."',
      tags:['fe','esperanza','tribulacion','prueba','bien','confianza'] },

    { id:'b7', tipo:'biblia', libroIdx:49, capIdx:3,  verIdx:5, verIdxEnd:6,
      titulo:'Filipenses 4:6-7',
      fragmento:'"Por nada estéis afanosos, sino sean conocidas\nvuestras peticiones delante de Dios.\nY la paz de Dios, que sobrepasa todo entendimiento,\nguardará vuestros corazones."',
      tags:['paz','ansiedad','oracion','afan','tranquilidad','confianza'] },

    { id:'b8', tipo:'biblia', libroIdx:57, capIdx:10, verIdx:0, verIdxEnd:2,
      titulo:'Hebreos 11:1-3',
      fragmento:'"Es pues la fe la certeza de lo que se espera,\nla convicción de lo que no se ve.\nPorque por ella alcanzaron buen testimonio los antiguos."',
      tags:['fe','confianza','certeza','creer','esperanza','valor'] },

    { id:'b9', tipo:'biblia', libroIdx:18, capIdx:31, verIdx:0, verIdxEnd:3,
      titulo:'Salmos 32:1-4',
      fragmento:'"Bienaventurado aquel cuya transgresión ha sido perdonada,\ny cubierto su pecado.\nBienaventurado el hombre a quien Jehová\nno culpa de iniquidad."',
      tags:['perdon','gracia','misericordia','salvacion','alegria'] },
];

// ---- Motor de preferencias ----
const PREF_KEY = 'user_preferences_v2';
const SHOWN_KEY = 'shown_history_v2';
const MIN_REPEAT_SHOWS = 5;   // no repetir hasta que hayan pasado N items
const MIN_REPEAT_MS = 180000; // ni antes de 3 minutos aunque hayan pasado N items

function loadPrefs() {
    try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch { return {}; }
}
function savePrefs(p) { localStorage.setItem(PREF_KEY, JSON.stringify(p)); }

function loadShownHistory() {
    try { return JSON.parse(localStorage.getItem(SHOWN_KEY)) || []; } catch { return []; }
}
function saveShownHistory(h) { localStorage.setItem(SHOWN_KEY, JSON.stringify(h.slice(0, 60))); }

// Cuando el usuario busca, acumulamos puntos en sus tags favoritos
function saveSearchToHistory(query) {
    if (!query || query.length < 2) return;
    const searches = JSON.parse(localStorage.getItem('search_history') || '[]');
    searches.unshift(query.toLowerCase().trim());
    localStorage.setItem('search_history', JSON.stringify(searches.slice(0, 80)));

    // Actualizar perfil de preferencias
    const prefs = loadPrefs();
    const q = query.toLowerCase();
    CATALOGO.forEach(item => {
        if (item.tags.some(tag => q.includes(tag) || tag.includes(q.split(' ')[0]))) {
            item.tags.forEach(tag => {
                prefs[tag] = (prefs[tag] || 0) + 1;
            });
        }
    });
    savePrefs(prefs);
}

// Calcular puntaje de relevancia para un item
function scoreItem(item, prefs) {
    if (!Object.keys(prefs).length) return Math.random(); // sin historial: aleatorio
    return item.tags.reduce((sum, tag) => sum + (prefs[tag] || 0), 0) + Math.random() * 0.5;
}

// Seleccionar siguiente item evitando repeticiones recientes
function selectNextItem() {
    const prefs = loadPrefs();
    const shown = loadShownHistory();
    const now = Date.now();

    // IDs mostrados recientemente
    const recentIds = new Set(
        shown.filter(s => {
            const positionAgo = shown.indexOf(s);
            const timeAgo = now - s.ts;
            return positionAgo < MIN_REPEAT_SHOWS || timeAgo < MIN_REPEAT_MS;
        }).map(s => s.id)
    );

    // Candidatos no mostrados recientemente
    let candidates = CATALOGO.filter(item => !recentIds.has(item.id));
    if (!candidates.length) candidates = CATALOGO; // si todos fueron mostrados, resetear

    // Ordenar por puntaje (mayor relevancia primero) + algo de aleatoriedad
    candidates.sort((a, b) => scoreItem(b, prefs) - scoreItem(a, prefs));

    // Tomar el primero (mejor puntuado)
    return candidates[0];
}

// ---- UI ----
let currentRecommendation = null;
let recommendInterval = null;

function getMoodLabel(item) {
    const prefs = loadPrefs();
    const topTag = Object.entries(prefs).sort((a,b) => b[1]-a[1])[0];
    const labels = {
        paz:'☮️ Para un momento de paz', alegria:'🎉 Para celebrar',
        fe:'🙏 Para fortalecer tu fe', temor:'💪 Cuando hay temor',
        adoracion:'✨ Para adorar', amor:'❤️ Sobre el amor de Dios',
        consuelo:'🌿 Un poco de consuelo', alabanza:'🎵 Para alabar',
        gracia:'🕊 Sobre la gracia de Dios', esperanza:'🌟 Con esperanza'
    };
    if (topTag && labels[topTag[0]]) return labels[topTag[0]];
    const h = new Date().getHours();
    if (h < 11) return '🌅 Para comenzar tu día';
    if (h < 19) return '📖 Para meditar hoy';
    return '🌙 Para cerrar el día en paz';
}

function showRecommendation() {
    const card = document.getElementById('recommendCard');
    if (!card) return;

    const item = selectNextItem();
    currentRecommendation = item;

    // Registrar como mostrado
    const shown = loadShownHistory();
    shown.unshift({ id: item.id, ts: Date.now() });
    saveShownHistory(shown);

    document.getElementById('recommendLabel').textContent = getMoodLabel(item);
    document.getElementById('recommendText').textContent =
        (item.tipo === 'himno' ? '🎵 ' : '📖 ') + item.titulo;
    document.getElementById('recommendSub').textContent = item.fragmento;

    card.style.display = 'block';
    card.style.opacity = '0';
    card.style.transform = 'translateY(-6px)';
    setTimeout(() => {
        card.style.transition = 'opacity 0.4s ease, transform 0.4s ease';
        card.style.opacity = '1';
        card.style.transform = 'translateY(0)';
    }, 30);
}

// Se llama al volver al menú principal
function refreshRecommendationOnHome() {
    showRecommendation();
}

function initRecommendations() {
    showRecommendation();
    if (recommendInterval) clearInterval(recommendInterval);
    recommendInterval = setInterval(showRecommendation, 50000);
}

document.addEventListener('DOMContentLoaded', initRecommendations);
