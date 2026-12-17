/*!
* Copyright (c) Microsoft Corporation.
* Licensed under the MIT License.
*/

import { SandDance } from '@msrvida/sanddance-react';
import { InputSearchExpression } from './controls/searchTerm';
import { InputSearchExpressionGroup } from './dialogs/search';
import { DataContent } from './interfaces';
import { parseDateText } from './valueParser';

import SearchExpressionGroup = SandDance.searchExpression.SearchExpressionGroup;

function comparableGroup(group: SearchExpressionGroup): SearchExpressionGroup {
    return { ...group, clause: null };
}

function compareGroup(a: SearchExpressionGroup, b: SearchExpressionGroup) {
    return SandDance.searchExpression.compareGroup(comparableGroup(a), comparableGroup(b));
}

export function compareGroups(haystack: SearchExpressionGroup[], needle: SearchExpressionGroup) {
    const groups: SearchExpressionGroup[] = [];
    let found = false;

    //look for item in all
    haystack.forEach(group => {
        if (compareGroup(group, needle)) {
            //if it exists, don't add it
            found = true;
        } else {
            groups.push(group);
        }
    });

    return { groups, found };
}

export function createInputSearch(search: SandDance.searchExpression.Search) {
    const groups = SandDance.searchExpression.ensureSearchExpressionGroupArray(search);
    const dialogSearch: InputSearchExpressionGroup[] = groups.map((group, groupIndex) => {
        return {
            key: groupIndex,
            ...group,
            expressions: group.expressions.map((ex, i) => {
                const ex2: InputSearchExpression = {
                    key: i,
                    ...ex,
                };
                return ex2;
            }),
        };
    });
    return dialogSearch;
}

/**
 * Make values comparable with dates in the data: equality compares with the text of a date, and ranges compare with its time.
 */
export function convertDateSearch(search: SandDance.searchExpression.Search, dataContent: DataContent): SearchExpressionGroup[] {
    const dateColumns = dataContent.columns.filter(c => c.type === 'date');
    return SandDance.searchExpression.ensureSearchExpressionGroupArray(search).map(group => ({
        ...group,
        expressions: group.expressions.map(ex => {
            if (!ex || !dateColumns.some(c => c.name === ex.name)) return ex;
            const value: any = ex.value;
            const parsed = typeof value === 'string' && parseDateText(value);
            const date: Date = value instanceof Date ? value : parsed ? parsed.date : null;
            if (!date) return ex;
            switch (ex.operator) {
                case '==':
                case '!=': {
                    const row = dataContent.data.find(d => d[ex.name] instanceof Date && +d[ex.name] === +date);
                    return { ...ex, value: row ? row[ex.name].toString() : value.toString() };
                }
                case '<':
                case '<=':
                case '>':
                case '>=':
                    return { ...ex, value: +date };
            }
            return ex;
        }),
    }));
}
