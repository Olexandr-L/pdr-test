import { Injectable } from '@angular/core';
import { TestData } from '@app/core/interfaces/questions.interfaces';
import { Action, createSelector, Selector, State, StateContext } from '@ngxs/store';
import { TestsActions } from './tests.action';
import { CloudActions } from '@app/core/cloud/cloud.actions';
import { PersistedDataActions } from '@app/core/persistence/persisted-data.actions';

@State<TestData[]>({
    name: 'tests',
    defaults: []
})
@Injectable()
export class TestsState {

    @Selector()
    static getAllTests(state: TestData[]) {
        return state;
    }

    static getTestById(id: number) {
        return createSelector([TestsState], (state: TestData[]) =>
            state.find(test => test.id === id) ?? null
        );
    }

    @Action(TestsActions.Save)
    saveTest({ getState, setState }: StateContext<TestData[]>, { test }: TestsActions.Save) {
        setState([...getState(), test]);
    }

    @Action([CloudActions.Merge, PersistedDataActions.Replace])
    merge({ setState }: StateContext<TestData[]>, { data }: CloudActions.Merge | PersistedDataActions.Replace) {
        if (data.tests) {
            setState(data.tests);
        }
    }
}