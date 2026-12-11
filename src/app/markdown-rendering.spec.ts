import { createMarkdownFormatter, formatObsidianMarkdown } from './markdown-rendering';

const TITLES: Record<string, string> = { NOTE: 'Nota', WARNING: 'Attenzione' };
const calloutTitle = (type: string) => TITLES[type] ?? null;
const format = (markdown: string) => formatObsidianMarkdown(markdown, calloutTitle);

describe('formatObsidianMarkdown', () => {
  it('restituisce una stringa vuota senza testo', () => {
    expect(format('')).toBe('');
    expect(formatObsidianMarkdown(null, calloutTitle)).toBe('');
  });

  it('trasforma un callout con titolo in intestazione con icona', () => {
    const result = format('> [!note] Da ricordare\n> Il testo del callout');
    expect(result).toContain('md-callout-header md-callout-note');
    expect(result).toContain('<span class="material-symbols-rounded md-callout-icon">edit</span>');
    expect(result).toContain('<span>Da ricordare</span>');
    expect(result).toContain('> Il testo del callout');
  });

  it('senza titolo usa quello tradotto del tipo', () => {
    expect(format('> [!warning]\n> testo')).toContain('<span>Attenzione</span>');
  });

  it('un tipo sconosciuto ha l\'icona info e il nome del tipo come titolo', () => {
    const result = format('> [!custom]\n> testo');
    expect(result).toContain('md-callout-icon">info</span>');
    expect(result).toContain('<span>Custom</span>');
  });

  it('una citazione normale resta una citazione', () => {
    const result = format('> solo una citazione');
    expect(result).not.toContain('md-callout');
    expect(result).toContain('> solo una citazione');
  });

  it('converte ==testo== in evidenziato, ma non nel codice', () => {
    expect(format('una parola ==importante== qui')).toContain('<mark>importante</mark>');
    expect(format('`a ==b== c`')).toContain('`a ==b== c`');
  });

  it('non tocca il contenuto dei blocchi di codice', () => {
    const code = '```\n> [!note] non un callout\n==non evidenziato==\n```';
    expect(format(code)).toContain(code);
  });

  it('trasforma i link interni di Obsidian in link alle ancore', () => {
    expect(format('vai a [[#Derivate]]')).toContain('[Derivate](#Derivate)');
    expect(format('vai a [[#Limiti notevoli|limiti]]')).toContain('[limiti](#Limiti%20notevoli)');
  });

  it('isola le formule $$ su righe proprie', () => {
    expect(format('testo $$x^2$$ altro')).toContain('\n\n$$\nx^2\n$$\n\n');
  });

  it('accetta gli a capo di Windows', () => {
    expect(format('> [!note] Titolo\r\n> testo')).toContain('<span>Titolo</span>');
  });
});

describe('createMarkdownFormatter', () => {
  it('rielabora il testo solo quando cambia', () => {
    const titles = vi.fn(calloutTitle);
    const formatter = createMarkdownFormatter(titles);
    const first = formatter('> [!note]\n> a');
    expect(formatter('> [!note]\n> a')).toBe(first);
    expect(titles).toHaveBeenCalledTimes(1);
    formatter('> [!warning]\n> b');
    expect(titles).toHaveBeenCalledTimes(2);
  });
});
