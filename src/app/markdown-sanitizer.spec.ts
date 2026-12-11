import { sanitizeMarkdownHtml } from './markdown-sanitizer';

/** HTML ripulito, dentro un elemento per poterlo interrogare */
function clean(html: string): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = sanitizeMarkdownHtml(html);
  return container;
}

describe('sanitizeMarkdownHtml', () => {
  it('rimuove gli script e lascia il testo', () => {
    const result = clean('<p>ciao</p><script>window.hacked = true</script>');
    expect(result.querySelector('script')).toBeNull();
    expect(result.textContent).toBe('ciao');
  });

  it('rimuove i gestori di eventi dalle immagini', () => {
    const img = clean('<img src="foto.png" onerror="alert(1)" onload="alert(2)">').querySelector('img');
    expect(img).not.toBeNull();
    expect(img!.getAttribute('src')).toBe('foto.png');
    expect(img!.hasAttribute('onerror')).toBe(false);
    expect(img!.hasAttribute('onload')).toBe(false);
  });

  it('rimuove i link javascript: e data:', () => {
    const links = clean('<a href="javascript:alert(1)">a</a><a href="data:text/html,<script>x</script>">b</a>')
      .querySelectorAll('a');
    expect(links.length).toBe(2);
    links.forEach((link) => expect(link.hasAttribute('href')).toBe(false));
  });

  it('lascia i link normali', () => {
    const link = clean('<a href="https://example.com/pagina">sito</a>').querySelector('a');
    expect(link!.getAttribute('href')).toBe('https://example.com/pagina');
  });

  it('rimuove iframe, moduli, pulsanti e fogli di stile', () => {
    const result = clean(
      '<iframe src="https://example.com"></iframe><form action="/x"><button>invia</button></form>' +
      '<style>body { display: none }</style><object data="x"></object><embed src="x">'
    );
    for (const tag of ['iframe', 'form', 'button', 'style', 'object', 'embed']) {
      expect(result.querySelector(tag)).toBeNull();
    }
  });

  it('toglie dagli stili in linea ciò che copre la pagina e lascia il resto', () => {
    const span = clean('<span style="position: fixed; z-index: 9999; color: red">x</span>').querySelector('span')!;
    expect(span.style.position).toBe('');
    expect(span.style.zIndex).toBe('');
    expect(span.style.color).toBe('red');
  });

  it('ammette position: relative', () => {
    const span = clean('<span style="position: relative">x</span>').querySelector('span')!;
    expect(span.style.position).toBe('relative');
  });

  it('toglie l\'attributo style se non resta niente', () => {
    const span = clean('<span style="position: absolute">x</span>').querySelector('span')!;
    expect(span.hasAttribute('style')).toBe(false);
  });

  it('lascia la formattazione del markdown', () => {
    const result = clean(
      '<h2 id="titolo">Titolo</h2><p><strong>grassetto</strong> <em>corsivo</em> <mark>evidenziato</mark></p>' +
      '<table><tr><td>cella</td></tr></table><details><summary>apri</summary>contenuto</details>'
    );
    for (const tag of ['h2', 'strong', 'em', 'mark', 'table', 'td', 'details', 'summary']) {
      expect(result.querySelector(tag)).not.toBeNull();
    }
    expect(result.querySelector('h2')!.id).toBe('titolo');
  });

  it('trasforma ogni input in una casella non modificabile delle liste di attività', () => {
    const input = clean('<input type="text" name="campo" value="valore">').querySelector('input')!;
    expect(input.getAttribute('type')).toBe('checkbox');
    expect(input.hasAttribute('disabled')).toBe(true);
    expect(input.hasAttribute('name')).toBe(false);
    expect(input.hasAttribute('value')).toBe(false);
  });
});
