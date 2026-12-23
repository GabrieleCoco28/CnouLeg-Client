import { downloadFileName } from './media-viewer.component';

describe('downloadFileName', () => {
  it('tiene il nome se ha già l\'estensione', () => {
    expect(downloadFileName('schema.webp', 'image/webp')).toBe('schema.webp');
    expect(downloadFileName('Lezione 3.MP4', 'video/mp4')).toBe('Lezione 3.MP4');
  });

  it('aggiunge l\'estensione dal tipo del file se manca', () => {
    expect(downloadFileName('foto lavagna', 'image/jpeg')).toBe('foto lavagna.jpg');
    expect(downloadFileName('registrazione', 'video/quicktime')).toBe('registrazione.mov');
    expect(downloadFileName('grafico', 'image/svg+xml; charset=utf-8')).toBe('grafico.svg');
  });

  it('toglie le cartelle dal nome', () => {
    expect(downloadFileName('appunti/immagini/schema.png', 'image/png')).toBe('schema.png');
    expect(downloadFileName('C:\\foto\\schema.png', 'image/png')).toBe('schema.png');
  });

  it('senza nome usa cnouleg, e con un tipo sconosciuto lascia il nome com\'è', () => {
    expect(downloadFileName('  ', 'image/png')).toBe('cnouleg.png');
    expect(downloadFileName('file', 'application/octet-stream')).toBe('file');
  });
});
