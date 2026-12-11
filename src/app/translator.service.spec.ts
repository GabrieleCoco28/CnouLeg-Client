import { TestBed } from '@angular/core/testing';
import { TranslatorService } from './translator.service';

describe('TranslatorService', () => {
  let translator: TranslatorService;

  beforeEach(() => {
    translator = TestBed.inject(TranslatorService);
  });

  /** Voci senza testo in una delle due lingue */
  function missing(table: Record<string, { it?: string; en?: string }>): string[] {
    return Object.entries(table)
      .filter(([, value]) => !value?.it?.trim() || !value?.en?.trim())
      .map(([key]) => key);
  }

  it('ogni etichetta ha il testo in italiano e in inglese', () => {
    expect(missing(translator.labels)).toEqual([]);
  });

  it('ogni materia, livello e callout ha il testo nelle due lingue', () => {
    expect(missing(translator.subjects)).toEqual([]);
    expect(missing(translator.schools)).toEqual([]);
    expect(missing(translator.callouts)).toEqual([]);
  });

  it('ogni materia ha un\'icona', () => {
    const withoutIcon = Object.entries(translator.subjects as Record<string, { icon?: string }>)
      .filter(([, value]) => !value.icon)
      .map(([key]) => key);
    expect(withoutIcon).toEqual([]);
  });

  it('una chiave sconosciuta restituisce la chiave stessa', () => {
    expect(translator.t('chiaveCheNonEsiste')).toBe('chiaveCheNonEsiste');
  });

  it('traduce nella lingua del browser', () => {
    const language = translator.getLanguage();
    expect(['it', 'en']).toContain(language);
    expect(translator.t('cancel')).toBe(translator.labels.cancel[language]);
  });

  it('il voto ha un decimale con il separatore della lingua', () => {
    const decimal = translator.getLanguage() === 'it' ? ',' : '.';
    expect(translator.formatRating(4.25)).toBe('4' + decimal + '3');
    expect(translator.formatRating(5)).toBe('5' + decimal + '0');
    expect(translator.formatRating(undefined)).toBe('0' + decimal + '0');
  });

  it('il titolo dei callout non dipende da maiuscole e minuscole', () => {
    expect(translator.calloutTitle('note')).toBe(translator.calloutTitle('NOTE'));
    expect(translator.calloutTitle('sconosciuto')).toBeNull();
  });
});
