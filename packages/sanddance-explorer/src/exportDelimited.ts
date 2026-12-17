/*!
* Copyright (c) Microsoft Corporation.
* Licensed under the MIT License.
*/

function toText(value: any) {
    if (value === null || value === undefined) {
        return '';
    }
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

export function convertToDelimited(data: object[], delimiter: string) {
    const quote = (value: any) => {
        const text = toText(value);
        const needsQuotes = [delimiter, '"', '\n', '\r'].some(s => text.indexOf(s) >= 0);
        return needsQuotes ? `"${text.replace(/"/g, '""')}"` : text;
    };
    //rows do not necessarily have the same fields
    const fieldSet = new Set<string>();
    data.forEach(row => Object.keys(row).forEach(fieldName => fieldSet.add(fieldName)));
    const fields = Array.from(fieldSet);
    const lines = data.map(row => fields.map(fieldName => quote(row[fieldName])).join(delimiter));
    lines.unshift(fields.map(quote).join(delimiter));
    return lines.join('\n');
}
