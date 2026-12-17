/*!
* Copyright (c) Microsoft Corporation.
* Licensed under the MIT License.
*/

import {
    DataContent,
    DataFile,
    DataFileType,
} from './interfaces';
import { convertToDates, convertToNumbers, inferNumericType, isDateColumn } from './valueParser';
import { SandDance } from '@msrvida/sanddance-react';

export const loadDataFile = (dataFile: DataFile, columnTypes?: SandDance.types.ColumnTypeMap) => new Promise<DataContent>((resolve, reject) => {
    const vega = SandDance.VegaMorphCharts.base.vega;
    const loader = vega.loader();

    function handleRawText(text: string) {
        let data: object[];
        try {
            data = vega.read(text, { type: dataFile.type, parse: {} });
        }
        catch (e) {
            reject(e);
        }
        if (data) {
            loadDataArray(data, dataFile.type, columnTypes).then(dc => {
                if (dataFile.snapshotsUrl) {
                    fetch(dataFile.snapshotsUrl)
                        .then(response => response.json())
                        .then(snapshots => {
                            dc.snapshots = snapshots;
                            resolve(dc);
                        })
                        .catch(reject);
                } else if (dataFile.snapshots) {
                    dc.snapshots = dataFile.snapshots;
                    resolve(dc);
                } else {
                    resolve(dc);
                }
            }).catch(reject);
        }
    }

    if (dataFile.dataUrl) {
        loader.load(dataFile.dataUrl).then(handleRawText).catch(reject);
    } else if (dataFile.rawText) {
        handleRawText(dataFile.rawText);
    } else {
        reject('dataFile object must have either dataUrl or rawText property set.');
    }
});

/**
 * Infer column types. Vega does not recognize formatted numbers such as 123,456, and it accepts text such as "A 1" as a date.
 */
function inferColumnTypes(data: object[], columnTypes: SandDance.types.ColumnTypeMap) {
    const fields = data.length ? Object.keys(data[0]) : [];
    const inferred: SandDance.types.ColumnTypeMap = SandDance.VegaMorphCharts.base.vega.inferTypes(data as any, fields);
    const textFields = fields.filter(name => inferred[name] === 'string' || inferred[name] === 'date');
    textFields.forEach(name => {
        inferred[name] = isDateColumn(data, name) ? 'date' : inferNumericType(data, name) || 'string';
    });
    const types = { ...inferred, ...columnTypes };
    return {
        types,
        dateFields: fields.filter(name => types[name] === 'date'),
        formattedNumberFields: textFields.filter(name => types[name] === 'integer' || types[name] === 'number'),
    };
}

export const loadDataArray = (data: object[], type: DataFileType, columnTypes?: SandDance.types.ColumnTypeMap) => new Promise<DataContent>((resolve, reject) => {
    const parse = type === 'csv' || type === 'tsv';
    if (parse) {
        //convert empty strings to null so that vega.inferType will get dates
        data.forEach(row => {
            for (const column in row) {
                if (row[column] === '') {
                    row[column] = null;
                }
            }
        });
    }
    const { types, dateFields, formattedNumberFields } = inferColumnTypes(data, columnTypes);
    let sourceData: object[];
    if (!parse) {
        sourceData = data;
        if (dateFields.length || formattedNumberFields.length) {
            //do not change values in the array of the host
            data = data.map(row => ({ ...row }));
        }
    }
    dateFields.forEach(name => convertToDates(data, name));
    formattedNumberFields.forEach(name => convertToNumbers(data, name));
    const columns = SandDance.util.
        getColumnsFromData(() => types, data)
        .filter(c => c.name && c.name.trim())
        .sort((a, b) => a.name.localeCompare(b.name));
    if (parse) {
        const booleanColumns = columns.filter(c => c.type === 'boolean');
        const numericColumns = columns.filter(c => c.type === 'integer' || c.type === 'number');
        data.forEach(obj => {
            booleanColumns.forEach(c => {
                obj[c.name] = ('' + obj[c.name]).toLowerCase() === 'true';
            });
            numericColumns.forEach(c => {
                const n = parseFloat(obj[c.name]);
                obj[c.name] = isNaN(n) ? null : n;
            });
        });
    }
    resolve({ data, columns, sourceData });
});
