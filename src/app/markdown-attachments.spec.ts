import {
  attachmentName,
  attachmentReference,
  isAttachmentReferenced,
  resolveAttachmentHref,
  setAttachmentResolver,
} from './markdown-attachments';

describe('attachmentName', () => {
  it('riconosce un nome di file semplice, anche codificato', () => {
    expect(attachmentName('schema.webp')).toBe('schema.webp');
    expect(attachmentName('foto%20%281%29.webp')).toBe('foto (1).webp');
    expect(attachmentName('./slide.pdf')).toBe('slide.pdf');
  });

  it('ignora URL, percorsi, ancore e query', () => {
    for (const href of [
      'https://example.com/a.png', 'data:image/png;base64,xx', 'javascript:alert(1)',
      '/content/altra-nota/a.png', '../a.png', 'cartella\\a.png', '#titolo', 'a.png?x=1',
    ]) {
      expect(attachmentName(href), href).toBeNull();
    }
  });

  it('non permette di risalire alle cartelle con nomi codificati', () => {
    expect(attachmentName('..')).toBeNull();
    expect(attachmentName('%2E%2E')).toBeNull();
    expect(attachmentName('a%2Fb.png')).toBeNull();
  });

  it('ignora valori vuoti e codifiche non valide', () => {
    expect(attachmentName('')).toBeNull();
    expect(attachmentName(null)).toBeNull();
    expect(attachmentName('%E0%A4%A')).toBeNull();
  });
});

describe('attachmentReference', () => {
  it('codifica spazi e parentesi, che chiuderebbero il link del markdown', () => {
    expect(attachmentReference('foto (1).png')).toBe('foto%20%281%29.png');
  });

  it('è l\'inverso di attachmentName', () => {
    const name = 'appunti #2 (bozza).pdf';
    expect(attachmentName(attachmentReference(name))).toBe(name);
  });
});

describe('isAttachmentReferenced', () => {
  it('trova il file in tutte le forme in cui si può scrivere', () => {
    const name = 'foto (1).png';
    expect(isAttachmentReferenced('![](foto%20%281%29.png)', name)).toBe(true);
    expect(isAttachmentReferenced('![](foto%20(1).png)', name)).toBe(true);
    expect(isAttachmentReferenced('nessun riferimento', name)).toBe(false);
  });
});

describe('resolveAttachmentHref', () => {
  it('usa il resolver della pagina e smette quando viene tolto', () => {
    const remove = setAttachmentResolver((name) => (name === 'a.png' ? 'https://server/content/nota/a.png' : null));
    expect(resolveAttachmentHref('a.png')).toBe('https://server/content/nota/a.png');
    expect(resolveAttachmentHref('b.png')).toBeNull();
    remove();
    expect(resolveAttachmentHref('a.png')).toBeNull();
  });

  it('togliere un resolver vecchio non tocca quello della pagina nuova', () => {
    const removeOld = setAttachmentResolver(() => 'vecchio');
    const removeNew = setAttachmentResolver(() => 'nuovo');
    removeOld();
    expect(resolveAttachmentHref('a.png')).toBe('nuovo');
    removeNew();
  });
});
