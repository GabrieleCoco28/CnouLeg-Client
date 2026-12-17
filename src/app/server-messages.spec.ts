import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { serverError, serverErrorText, serverMessageKey } from './server-messages';
import { TranslatorService } from './translator.service';

const response = (status: number, error: unknown) => new HttpErrorResponse({ status, error });

describe('messaggi del server', () => {
  let translator: TranslatorService;

  beforeEach(() => {
    translator = TestBed.inject(TranslatorService);
  });

  it('serverError legge il campo error del corpo', () => {
    expect(serverError(response(400, { status: 400, error: 'Wrong password.' }))).toBe('Wrong password.');
    expect(serverError(response(400, 'Bad Request'))).toBeNull();
    expect(serverError(response(400, { error: '' }))).toBeNull();
    expect(serverError(null)).toBeNull();
  });

  it('traduce un messaggio conosciuto', () => {
    const err = response(400, { error: 'Invalid birthdate: it cannot be in the future.' });
    expect(serverMessageKey(err)).toBe('birthInFuture');
    expect(serverErrorText(translator, err)).toBe(translator.t('birthInFuture'));
  });

  it('traduce il 404 del salvataggio di un profilo che non esiste più', () => {
    const err = response(404, { status: 404, error: 'Profile not found.' });
    expect(serverMessageKey(err)).toBe('srvProfileNotFound');
    expect(serverErrorText(translator, err)).toBe(translator.t('srvProfileNotFound'));
  });

  it('mostra così com\'è un messaggio che non conosce', () => {
    const err = response(400, { error: 'Something new.' });
    expect(serverMessageKey(err)).toBeNull();
    expect(serverErrorText(translator, err)).toBe('Something new.');
  });

  it('senza messaggio usa quello generico dello status', () => {
    expect(serverErrorText(translator, response(409, null))).toBe(translator.t('errorConflict'));
    expect(serverErrorText(translator, response(429, null))).toBe(translator.t('errorTooManyRequests'));
    expect(serverErrorText(translator, new Error('x'))).toBe(translator.t('errorServer'));
  });
});
