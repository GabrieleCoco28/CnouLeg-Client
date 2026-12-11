import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Routes } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorIntl, MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatRadioModule } from '@angular/material/radio';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatTooltipModule } from '@angular/material/tooltip';

import { AdminShellComponent } from './admin-shell/admin-shell.component';
import { LogPageComponent } from './log-page/log-page.component';
import { ModerationDialogComponent } from './moderation-dialog/moderation-dialog.component';
import { ReportsPageComponent } from './reports-page/reports-page.component';
import { SnapshotComponent } from './snapshot/snapshot.component';
import { adminGuard } from './staff.guard';
import { UserPageComponent } from './user-page/user-page.component';
import { UsersPageComponent } from './users-page/users-page.component';
import { TranslatorService } from '../translator.service';
import { LanguageMenuComponent } from '../language-menu/language-menu.component';

/** Etichette della paginazione nella lingua del sito */
function paginatorIntl(translator: TranslatorService): MatPaginatorIntl {
  const intl = new MatPaginatorIntl();
  intl.firstPageLabel = translator.t('firstPage');
  intl.lastPageLabel = translator.t('lastPage');
  intl.nextPageLabel = translator.t('nextPage');
  intl.previousPageLabel = translator.t('previousPage');
  intl.getRangeLabel = (page, pageSize, length) => {
    const start = length === 0 ? 0 : page * pageSize + 1;
    const end = Math.min(length, (page + 1) * pageSize);
    return translator.t('pageRange').replace('{start}', String(start)).replace('{end}', String(end)).replace('{total}', String(length));
  };
  return intl;
}

/**
 * Pannello di moderazione, caricato a parte solo da chi lo apre (/admin).
 * Il guard staffGuard sulla rotta in app-routing lo apre a moderatori e
 * amministratore; il registro è solo per l'amministratore.
 */
const routes: Routes = [
  {
    path: '',
    component: AdminShellComponent,
    children: [
      { path: '', redirectTo: 'reports', pathMatch: 'full' },
      { path: 'reports', component: ReportsPageComponent },
      { path: 'users', component: UsersPageComponent },
      { path: 'users/:id', component: UserPageComponent },
      { path: 'log', component: LogPageComponent, canMatch: [adminGuard] },
      { path: '**', redirectTo: 'reports' },
    ],
  },
];

@NgModule({
  declarations: [
    AdminShellComponent,
    ReportsPageComponent,
    UsersPageComponent,
    UserPageComponent,
    LogPageComponent,
    ModerationDialogComponent,
    SnapshotComponent,
  ],
  imports: [
    CommonModule,
    FormsModule,
    RouterModule.forChild(routes),
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatMenuModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    MatRadioModule,
    MatToolbarModule,
    MatTooltipModule,
    LanguageMenuComponent,
  ],
  providers: [{ provide: MatPaginatorIntl, useFactory: paginatorIntl, deps: [TranslatorService] }],
})
export class AdminModule {}
