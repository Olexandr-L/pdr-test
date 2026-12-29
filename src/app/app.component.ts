import { ChangeDetectionStrategy, Component, ElementRef, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { filter, map } from 'rxjs';
import { ActReaderService } from './core/services/act-reader.service';
import { ThemeService } from './core/theme/theme.service';
import { AccountMenuComponent } from './shared/components/account-menu/account-menu.component';
import { IconComponent, IconName } from './shared/components/icon/icon.component';
import { StorageAlertComponent } from './shared/components/storage-alert/storage-alert.component';

interface NavItem {
  label: string;
  link: string;
  icon: IconName;
}

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent, StorageAlertComponent, AccountMenuComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private readonly router = inject(Router);
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  /** The current page; null until the first navigation. `data.focus` hides the header (a test is running). */
  protected readonly route = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => deepestChild(this.router.routerState.snapshot.root)),
    ),
    { initialValue: null },
  );

  protected readonly nav: NavItem[] = [
    { label: 'Головна', link: '/', icon: 'home' },
    { label: 'Теми', link: '/category-list', icon: 'book' },
    { label: 'Правила', link: '/acts', icon: 'law' },
    { label: 'Результати', link: '/result', icon: 'chart' },
  ];

  constructor() {
    // Applies the saved theme.
    inject(ThemeService);
    inject(ActReaderService).init();

    // The browser dropped a part of the saved app, and the server has only a newer version: load that one.
    inject(SwUpdate)
      .unrecoverable.pipe(takeUntilDestroyed())
      .subscribe(() => location.reload());
  }

  /** A plain "#main" link would navigate to <base href>. */
  protected skipToContent(event: Event) {
    event.preventDefault();
    this.main().nativeElement.focus();
  }
}

function deepestChild(route: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
  while (route.firstChild) {
    route = route.firstChild;
  }
  return route;
}
