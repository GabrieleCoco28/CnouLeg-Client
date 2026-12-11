import { CUSTOM_ELEMENTS_SCHEMA, NgModule, inject, provideAppInitializer } from '@angular/core';
import { NavigationHistoryService } from './navigation-history.service';
import { SessionService } from './session.service';
import { RouterModule } from '@angular/router';
import { BrowserModule } from '@angular/platform-browser';
import {
    provideMarkdown,
    MarkdownComponent,
    MarkdownPipe,
    KATEX_OPTIONS,
    MARKED_OPTIONS,
    SANITIZE,
} from 'ngx-markdown';
import { createMarkdownRenderer, sanitizeMarkdownHtml } from './markdown-sanitizer';
import { ImageCropperComponent } from 'ngx-image-cropper';

import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';

import { HTTP_INTERCEPTORS, HttpClient, provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { provideAnimations } from '@angular/platform-browser/animations';

import { CopyButtonComponent } from './copy-button/copy-button.component';
import { NotesHeaderComponent } from './notes-header/notes-header.component';
import { CommentCardComponent } from './comment-card/comment-card.component';
import { MediaViewerComponent } from './media-viewer/media-viewer.component';
import { NoteCardComponent } from './note-card/note-card.component';
import { ScanNotesDialogComponent } from './scan-notes-dialog/scan-notes-dialog.component';
import { AvatarCropDialogComponent } from './avatar-crop-dialog/avatar-crop-dialog.component';
import { AvatarPickerComponent } from './avatar-picker/avatar-picker.component';
import { NoteNotFoundComponent } from './note-not-found/note-not-found.component';
import { SearchHeaderComponent } from './search-header/search-header.component';
import { RegisterComponent } from './register/register.component';
import { LoginRegisterHeaderComponent } from './login-register-header/login-register-header.component';
import { SuccessfulRegistrationComponent } from './successful-registration/successful-registration.component';
import { AccountDeletedComponent } from './account-deleted/account-deleted.component';
import { LoginComponent } from './login/login.component';
import { AccessDialogComponent } from './access-dialog/access-dialog.component';
import { ConfirmDialogComponent } from './confirm-dialog/confirm-dialog.component';
import { CredentialsDialogComponent } from './credentials-dialog/credentials-dialog.component';

import { MatButtonModule } from '@angular/material/button';
import { MatDivider } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatCheckbox } from '@angular/material/checkbox';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS, MatFormFieldModule, MatLabel } from '@angular/material/form-field';
import {
    DateAdapter,
    MAT_DATE_FORMATS,
    MAT_DATE_LOCALE,
    MatOption,
} from '@angular/material/core';
import { MatSelectModule } from '@angular/material/select';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatCardModule } from '@angular/material/card';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatChipsModule } from '@angular/material/chips';
import { MatInputModule } from '@angular/material/input';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatStepperIntl, MatStepperModule } from '@angular/material/stepper';
import { TranslatorService } from './translator.service';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatMenuModule } from '@angular/material/menu';
import { DragDropModule } from '@angular/cdk/drag-drop';
import { KATEX_MACROS } from './markdown-rendering';
import {
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
} from '@angular/material/dialog';
import { MatButtonToggleModule } from '@angular/material/button-toggle';

import { NgxSpinnerModule } from 'ngx-spinner';

import { FormsModule, ReactiveFormsModule } from '@angular/forms';

import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideNativeDateAdapter } from '@angular/material/core';

import { Ng2FittextModule } from 'ng2-fittext';
import { NoteComponent } from './note/note.component';
import { SearchComponent } from './search/search.component';
import { TruncateName } from './truncate-name-pipe';
import { NumberSuffixPipe } from './number-suffix-pipe';

import { MomentDateAdapter } from '@angular/material-moment-adapter';
import { MY_FORMATS } from './cnou-leg-api.service';
import { JwtInterceptorService } from './jwt-interceptor.service';
import { ApiErrorInterceptor } from './api-error.interceptor';
import { UserComponent } from './user/user.component';
import { UserNotFoundComponent } from './user-not-found/user-not-found.component';
import { SnackBarCopiedToClipboardComponent } from './snack-bar-copied-to-clipboard/snack-bar-copied-to-clipboard.component';
import { MarkdownEditorComponent } from './markdown-editor/markdown-editor.component';
import { MarkdownLinkDialogComponent } from './markdown-link-dialog/markdown-link-dialog.component';
import { FilterDialogComponent } from './filter-dialog/filter-dialog.component';
import { ReportDialogComponent } from './report-dialog/report-dialog.component';
import { StaffBadgeComponent } from './staff-badge/staff-badge.component';
import { NoteSortComponent } from './note-sort/note-sort.component';
import { LanguageMenuComponent } from './language-menu/language-menu.component';
import { MatRadioModule } from '@angular/material/radio';

@NgModule({
    declarations: [
        AppComponent,
        CopyButtonComponent,
        NotesHeaderComponent,
        CommentCardComponent,
        NoteComponent,
        SearchComponent,
        MediaViewerComponent,
        NoteCardComponent,
        ScanNotesDialogComponent,
        AvatarCropDialogComponent,
        AvatarPickerComponent,
        NoteNotFoundComponent,
        SearchHeaderComponent,
        RegisterComponent,
        LoginRegisterHeaderComponent,
        SuccessfulRegistrationComponent,
        AccountDeletedComponent,
        LoginComponent,
        AccessDialogComponent,
        ConfirmDialogComponent,
        CredentialsDialogComponent,
        UserComponent,
        UserNotFoundComponent,
        SnackBarCopiedToClipboardComponent,
        MarkdownEditorComponent,
        MarkdownLinkDialogComponent,
        FilterDialogComponent,
        ReportDialogComponent,
        StaffBadgeComponent,
        NoteSortComponent
    ],
    bootstrap: [AppComponent],
    schemas: [CUSTOM_ELEMENTS_SCHEMA], imports: [
        BrowserModule,
        AppRoutingModule,
        MarkdownComponent,
        MarkdownPipe,
        MatIconModule,
        MatButtonModule,
        DragDropModule,
        MatDivider,
        MatCheckbox,
        MatFormFieldModule,
        MatLabel,
        MatOption,
        MatSelectModule,
        MatToolbarModule,
        MatCardModule,
        MatStepperModule,
        MatTooltipModule,
        MatChipsModule,
        MatInputModule,
        MatExpansionModule,
        Ng2FittextModule,
        RouterModule.forRoot([]),
        MatProgressSpinnerModule,
        NgxSpinnerModule,
        TruncateName,
        NumberSuffixPipe,
        ReactiveFormsModule,
        MatDatepickerModule,
        MatDialogActions,
        MatDialogClose,
        MatDialogContent,
        MatDialogTitle,
        MatMenuModule,
        ImageCropperComponent,
        FormsModule,
        MatButtonToggleModule,
        MatRadioModule,
        LanguageMenuComponent], providers: [
            provideHttpClient(withInterceptorsFromDi()),
            provideMarkdown({
                loader: HttpClient,
                // Sorgente dei diagrammi Mermaid inserito come testo, non come HTML
                markedOptions: {
                    provide: MARKED_OPTIONS,
                    useFactory: () => ({ renderer: createMarkdownRenderer() }),
                },
                // HTML delle note ripulito da script e simili prima di entrare nella pagina
                sanitize: { provide: SANITIZE, useValue: sanitizeMarkdownHtml },
                katexOptions: {
                    provide: KATEX_OPTIONS,
                    useValue: {
                        throwOnError: false,
                        nonStandard: true,
                        // \cases{...}, \pmatrix{...} ecc. come in Obsidian (vedi KATEX_MACROS)
                        macros: { ...KATEX_MACROS },
                    },
                },
            }),
            provideAnimationsAsync(),
            // Avviato prima della navigazione iniziale, per registrarla nella cronologia
            provideAppInitializer(() => {
                inject(NavigationHistoryService);
            }),
            // Ruolo nello staff letto all'avvio (voce "Pannello" nei menu)
            provideAppInitializer(() => {
                inject(SessionService);
            }),
            provideAnimations(),
            provideNativeDateAdapter(),
            // Etichette dello stepper ("Optional", e per i lettori di schermo "Completed"/"Editable") nella lingua del sito
            {
                provide: MatStepperIntl,
                useFactory: (translator: TranslatorService) => {
                    const intl = new MatStepperIntl();
                    intl.optionalLabel = translator.t('stepOptional');
                    intl.completedLabel = translator.t('stepCompleted');
                    intl.editableLabel = translator.t('stepEditable');
                    return intl;
                },
                deps: [TranslatorService],
            },
            {
                provide: DateAdapter,
                useClass: MomentDateAdapter,
                deps: [MAT_DATE_LOCALE],
            },
            { provide: MAT_DATE_FORMATS, useValue: MY_FORMATS },
            {
                provide: HTTP_INTERCEPTORS,
                useClass: JwtInterceptorService,
                multi: true,
            },
            // Dopo quello del token: vede l'header Authorization della richiesta
            {
                provide: HTTP_INTERCEPTORS,
                useClass: ApiErrorInterceptor,
                multi: true,
            },
            {
                provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
                useValue: { subscriptSizing: 'dynamic' },
            },
            provideHttpClient(withXhr(), withInterceptorsFromDi()),
        ]
})
export class AppModule { }
