/*!
* Copyright (c) Microsoft Corporation.
* Licensed under the MIT License.
*/

/** Lists with fewer items than this are quicker to scan than to filter. */
export const minFilterableItems = 8;

//NFKC makes full-width and half-width forms of the same character equal
const normalize = (text: string) => (text || '').normalize('NFKC').toLowerCase();

/**
 * Create a case-insensitive predicate which is true when a text contains every word of the filter, in any order.
 * @param filter Words to find, separated by whitespace. An empty filter matches everything.
 */
export function createTextFilter(filter: string) {
    const words = normalize(filter).split(/\s+/).filter(Boolean);
    return (text: string) => {
        const normalized = normalize(text);
        return words.every(word => normalized.indexOf(word) >= 0);
    };
}
