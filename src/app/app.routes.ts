import { ActivatedRouteSnapshot, CanDeactivateFn, Routes } from '@angular/router';
import { HomeComponent } from './pages/home/home.component';
import { categories } from './core/maps/categories.map';
import type { TestComponent } from './pages/test/test.component';

const categoryName = (route: ActivatedRouteSnapshot) =>
    categories.find((category) => category.id === Number(route.params['id']))?.name ?? 'Тема';

const loadTest = () => import('./pages/test/test.component').then((m) => m.TestComponent);

/** An exam is taken in one go: ask before leaving it. */
const confirmLeave: CanDeactivateFn<TestComponent> = (component) => component.canLeave();

/** `data.focus`: no app header or navigation, the page has its own bar. */
export const routes: Routes = [
    {
        path: '',
        component: HomeComponent,
    },
    {
        path: 'test',
        loadComponent: loadTest,
        canDeactivate: [confirmLeave],
        title: 'Іспит',
        data: { mode: 'exam', focus: true },
    },
    {
        path: 'test/:id',
        loadComponent: loadTest,
        canDeactivate: [confirmLeave],
        title: (route) => `Іспит: ${categoryName(route)}`,
        data: { mode: 'categoryExam', focus: true },
    },
    {
        path: 'category-list',
        loadComponent: () =>
            import('./pages/category-list/category-list.component').then((m) => m.CategoryListComponent),
        title: 'Теми',
    },
    {
        path: 'category',
        redirectTo: 'category-list',
    },
    {
        path: 'category/:id',
        loadComponent: loadTest,
        title: categoryName,
        data: { mode: 'learning', focus: true },
    },
    {
        path: 'acts',
        loadComponent: () => import('./pages/act-list/act-list.component').then((m) => m.ActListComponent),
        title: 'Правила й закони',
    },
    {
        path: 'daily',
        loadComponent: loadTest,
        title: 'Повторення на сьогодні',
        data: { mode: 'daily', focus: true },
    },
    {
        path: 'mistakes',
        loadComponent: loadTest,
        title: 'Робота над помилками',
        data: { mode: 'mistakes', focus: true },
    },
    {
        path: 'result',
        loadComponent: () => import('./pages/result-list/result-list.component').then((m) => m.ResultListComponent),
        title: 'Результати',
    },
    {
        path: 'result/:id',
        loadComponent: () => import('./pages/result/result.component').then((m) => m.ResultComponent),
        title: 'Результат',
    },
    {
        path: 'achievements',
        loadComponent: () =>
            import('./pages/achievement-list/achievement-list.component').then((m) => m.AchievementListComponent),
        title: 'Досягнення',
    },
    {
        // Unknown or removed pages (e.g. the former "/backup") open the home page instead of a blank one.
        path: '**',
        redirectTo: '',
    },
];
