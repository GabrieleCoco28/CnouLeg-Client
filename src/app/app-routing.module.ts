import { NgModule } from '@angular/core';
import {
  RouterModule,
  Routes,
  provideRouter,
  withInMemoryScrolling,
  withViewTransitions,
} from '@angular/router';
import { SearchComponent } from './search/search.component';
import { NoteComponent } from './note/note.component';
import { NoteNotFoundComponent } from './note-not-found/note-not-found.component';
import { RegisterComponent } from './register/register.component';
import { SuccessfulRegistrationComponent } from './successful-registration/successful-registration.component';
import { AccountDeletedComponent } from './account-deleted/account-deleted.component';
import { LoginComponent } from './login/login.component';
import { UserComponent } from './user/user.component';
import { UserNotFoundComponent } from './user-not-found/user-not-found.component';
import { MarkdownEditorComponent } from './markdown-editor/markdown-editor.component';
import { staffGuard } from './admin/staff.guard';
import { choosePageTransition } from './page-transitions';

const routes: Routes = [
  { path: '', component: SearchComponent, data: { state: 'search' } },
  {
    path: 'note',
    children: [
      {
        path: ':id',
        component: NoteComponent,
      },
      {
        path: '',
        redirectTo: '/noteNotFound',
        pathMatch: 'full',
      },
      // Vecchi indirizzi degli slider: ora il viewer si apre sopra la nota
      { path: ':id/images', redirectTo: ':id', pathMatch: 'full' },
      { path: ':id/videos', redirectTo: ':id', pathMatch: 'full' },
      { path: ':id/images/:index', redirectTo: ':id', pathMatch: 'full' },
      { path: ':id/videos/:index', redirectTo: ':id', pathMatch: 'full' },
    ],
  },
  {
    path: 'user',
    children: [
      {
        path: '',
        redirectTo: '/userNotFound',
        pathMatch: 'full',
      },
      {
        path: ':id',
        component: UserComponent,
      },
    ],
  },
  {
    path: 'editor',
    children: [
      {
        path: '',
        component: MarkdownEditorComponent
      },
      {
        path: ':id',
        component: MarkdownEditorComponent,
      },
    ],
  },
  { path: 'registrationDone', component: SuccessfulRegistrationComponent },
  { path: 'accountDeleted', component: AccountDeletedComponent },
  { path: 'register', component: RegisterComponent },
  { path: 'login', component: LoginComponent },
  { path: 'noteNotFound', component: NoteNotFoundComponent },
  { path: 'userNotFound', component: UserNotFoundComponent },
  // Pannello di moderazione: caricato a parte, solo per moderatori e amministratore
  {
    path: 'admin',
    canMatch: [staffGuard],
    loadChildren: () => import('./admin/admin.module').then((m) => m.AdminModule),
  },
  { path: '**', redirectTo: '/', pathMatch: 'full' },
];

@NgModule({
  // RouterModule senza forRoot porta solo le direttive (routerLink, router-outlet):
  // il router lo configura provideRouter, che accetta anche le opzioni delle transizioni
  imports: [RouterModule],
  exports: [RouterModule],
  providers: [
    provideRouter(
      routes,
      // Ogni pagina parte dall'alto. Al ritorno nella ricerca la posizione la
      // ripristina SearchComponent, centrando la nota da cui si era usciti
      withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
      // Animazione tra le pagine (nessuna al primo caricamento): vedi page-transitions.ts
      withViewTransitions({ skipInitialTransition: true, onViewTransitionCreated: choosePageTransition })
    ),
  ],
})
export class AppRoutingModule {}
