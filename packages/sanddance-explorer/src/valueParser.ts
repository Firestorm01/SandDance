/*!
* Copyright (c) Microsoft Corporation.
* Licensed under the MIT License.
*/

import { DateWithSource } from './interfaces';

const pad = (n: number | string, length = 2) => ('0000' + n).slice(-Math.max(length, String(n).length));

//full-width characters are converted to half-width
const normalize = (text: string) => text.normalize('NFKC').trim();

export const isBlank = (value: any) => value === null || value === undefined || (typeof value === 'string' && !value.trim());

const numberPattern = /^([-+−△▲])?\s*([¥\\$€£])?\s*([-+−])?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*([%円])?$/;

interface ParsedNumber {
    value: number;
    unit: string;
}

/**
 * Parse formatted numbers, such as 123,456 or ¥1,200 or 12.5% or (1,000) or △300.
 * A percentage keeps the number which is shown, so 12% is 12.
 */
export function parseNumberText(input: string): ParsedNumber {
    let text = normalize(input);
    const accountingNegative = /^\(.*\)$/.test(text);
    if (accountingNegative) {
        text = text.slice(1, -1).trim();
    }
    const match = numberPattern.exec(text);
    if (!match) return null;
    const [, sign1, prefix, sign2, integer, fraction, suffix] = match;
    if ((sign1 && sign2) || (prefix && suffix) || (accountingNegative && (sign1 || sign2))) return null;
    //a leading zero means a code, not a quantity
    if (integer.length > 1 && integer[0] === '0') return null;
    const sign = sign1 || sign2;
    const negative = accountingNegative || (sign && sign !== '+');
    const value = parseFloat(integer.replace(/,/g, '') + (fraction || ''));
    let unit = prefix || suffix || '';
    if (unit === '\\' || unit === '円') {
        //a Japanese yen sign may be decoded as a backslash
        unit = '¥';
    }
    return { value: negative && value ? -value : value, unit };
}

/**
 * Get the numeric type of a column of formatted numbers, or null if any value is not a number, or if units are mixed.
 */
export function inferNumericType(data: object[], columnName: string): 'integer' | 'number' {
    let unit: string;
    let allIntegers = true;
    for (let i = 0; i < data.length; i++) {
        const value = data[i][columnName];
        if (isBlank(value)) continue;
        const parsed = typeof value === 'number' ? { value, unit: '' } : typeof value === 'string' ? parseNumberText(value) : null;
        if (!parsed || (unit !== undefined && unit !== parsed.unit)) return null;
        unit = parsed.unit;
        allIntegers = allIntegers && Number.isInteger(parsed.value);
    }
    return unit === undefined ? null : allIntegers ? 'integer' : 'number';
}

enum DatePrecision { month, day, minute, second, millisecond }

interface ParsedDate {
    date: Date;
    precision: DatePrecision;
    /** The text has a time zone, so it is not a local time. */
    zoned: boolean;
}

const datePattern = new RegExp([
    /^(\d{4})(?:([/.-])(\d{1,2})(?:\2(\d{1,2}))?|年\s*(\d{1,2})月(?:\s*(\d{1,2})日)?)/, //2024/1/5 or 2024年1月5日, the day is optional
    /(?:[T\s]\s*(\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3})\d*)?)?)?$/,
].map(re => re.source).join(''));

const zonedPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:?\d{2})$/;
const monthFirstPattern = /^\d{1,2}(?:\/\d{1,2}\/(?:\d{2}|\d{4})|-\d{1,2}-\d{4})(?:\s+\d{1,2}:\d{2}.*)?$/;
const monthNamePattern = /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i;

function precisionOf(date: Date) {
    return date.getMilliseconds() ? DatePrecision.millisecond
        : date.getSeconds() ? DatePrecision.second
            : date.getHours() || date.getMinutes() ? DatePrecision.minute
                : DatePrecision.day;
}

/**
 * Parse text which looks like a date. This is more strict than Date.parse(), which also accepts text such as "A 1".
 */
export function parseDateText(input: string): ParsedDate {
    const text = normalize(input)
        .replace(/\s*\([日月火水木金土](?:曜日?)?\)/, '') //day of week, such as (金)
        .replace(/(\d{1,2})時(\d{1,2})分(?:(\d{1,2})秒)?$/, (_, h, m, s) => [h, m, s].filter(Boolean).map(n => pad(n)).join(':')); //10時30分
    const match = datePattern.exec(text);
    if (match) {
        const [, year, , m1, d1, m2, d2, hour, minute, second, fraction] = match;
        const month = +(m1 || m2);
        const day = d1 || d2;
        if (hour && !day) return null;
        const values = [+year, month - 1, +(day || 1), +(hour || 0), +(minute || 0), +(second || 0), +((fraction || '') + '000').slice(0, 3)];
        const date = new Date(values[0], values[1], values[2], values[3], values[4], values[5], values[6]);
        //values which are out of range roll over to another date
        const valid = values[0] >= 1000 && date.getFullYear() === values[0] && date.getMonth() === values[1] && date.getDate() === values[2]
            && values[3] < 24 && values[4] < 60 && values[5] < 60;
        return valid ? { date, precision: day ? precisionOf(date) : DatePrecision.month, zoned: false } : null;
    }
    const zoned = zonedPattern.test(text);
    if (zoned || monthFirstPattern.test(text) || (monthNamePattern.test(text) && /\d{4}/.test(text))) {
        const date = new Date(text);
        if (!isNaN(+date)) {
            return { date, precision: precisionOf(date), zoned: zoned || /\b(?:GMT|UTC)\b|Z$/.test(text) };
        }
    }
    return null;
}

function parseDateValue(value: any): ParsedDate {
    if (value instanceof Date) {
        return isNaN(+value) ? null : { date: value, precision: precisionOf(value), zoned: true };
    }
    return typeof value === 'string' ? parseDateText(value) : null;
}

export function isDateColumn(data: object[], columnName: string) {
    let found = false;
    for (let i = 0; i < data.length; i++) {
        const value = data[i][columnName];
        if (isBlank(value)) continue;
        if (!parseDateValue(value)) return false;
        found = true;
    }
    return found;
}

function formatDate(date: Date, precision: DatePrecision) {
    let text = `${pad(date.getFullYear(), 4)}/${pad(date.getMonth() + 1)}`;
    if (precision >= DatePrecision.day) text += `/${pad(date.getDate())}`;
    if (precision >= DatePrecision.minute) text += ` ${pad(date.getHours())}:${pad(date.getMinutes())}`;
    if (precision >= DatePrecision.second) text += `:${pad(date.getSeconds())}`;
    if (precision >= DatePrecision.millisecond) text += `.${pad(date.getMilliseconds(), 3)}`;
    return text;
}

/**
 * Convert a column to dates which are shown as yyyy/MM/dd, with the time only when the column has times.
 */
export function convertToDates(data: object[], columnName: string) {
    const parsedValues = data.map(row => isBlank(row[columnName]) ? null : parseDateValue(row[columnName]));
    const precision = parsedValues.reduce((max, p) => p ? Math.max(max, p.precision) : max, DatePrecision.month);
    //rows with the same date share an object, because search compares objects by reference
    const dates = new Map<number, DateWithSource>();
    data.forEach((row, i) => {
        const parsed = parsedValues[i];
        if (!parsed) {
            if (isBlank(row[columnName])) {
                row[columnName] = null;
            }
            return;
        }
        const time = +parsed.date;
        let date = dates.get(time);
        if (!date) {
            const label = formatDate(parsed.date, precision);
            date = new Date(time) as DateWithSource;
            date.input = typeof row[columnName] === 'string' ? row[columnName] : label;
            date.toString = () => label;
            if (!parsed.zoned) {
                //export the local date, the default is UTC which may be another day
                date.toJSON = () => label;
            }
            dates.set(time, date);
        }
        row[columnName] = date;
    });
}

export function convertToNumbers(data: object[], columnName: string) {
    data.forEach(row => {
        const value = row[columnName];
        if (typeof value === 'number') return;
        const parsed = typeof value === 'string' ? parseNumberText(value) : null;
        if (parsed) {
            row[columnName] = parsed.value;
        } else if (isBlank(value)) {
            row[columnName] = null;
        }
    });
}
