/*!
* Copyright (c) Microsoft Corporation.
* Licensed under the MIT License.
*/

import { base } from '../base';
import { strings } from '../language';
import { createTextFilter, minFilterableItems } from '../textFilter';
import { TextField } from './textfield';
import { SandDance } from '@msrvida/sanddance-react';

export interface Props {
    allColumns: SandDance.types.Column[];
    exclusions: string[];
    toggleExclusion: (columnName: string) => void;
}

export function ToggleColumns(props: Props) {
    const [filter, setFilter] = base.react.useState('');
    const ref = base.react.useRef<HTMLDivElement>(null);
    const unfilteredHeight = base.react.useRef<number>(undefined);
    const matches = createTextFilter(filter);
    const columns = props.allColumns.filter(c => matches(c.name));
    return (
        //keep the height while filtering, otherwise the dialog resizes and the text box moves during typing
        <div ref={ref} style={{ minHeight: filter ? unfilteredHeight.current : undefined }}>
            {props.allColumns.length >= minFilterableItems && (
                <TextField
                    ariaLabel={strings.labelFilterColumns}
                    autoComplete="off"
                    iconProps={{ iconName: 'Search' }}
                    placeholder={strings.labelFilterColumns}
                    styles={{ root: { marginBottom: 12 } }}
                    value={filter}
                    onChange={(e, value) => {
                        if (!filter) {
                            unfilteredHeight.current = ref.current.offsetHeight;
                        }
                        setFilter(value || '');
                    }}
                />
            )}
            {columns.map(c => (
                <div key={c.name}>
                    <label>
                        <base.fluentUI.Toggle
                            checked={props.exclusions.indexOf(c.name) < 0}
                            inlineLabel={true}
                            label={c.name}
                            onChange={() => props.toggleExclusion(c.name)}
                        />
                    </label>
                </div>
            ))}
            <div role="status">
                {filter && columns.length === 0 && strings.labelFilterNoMatches}
            </div>
        </div>
    );
}
