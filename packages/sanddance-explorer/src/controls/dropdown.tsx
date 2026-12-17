/*!
* Copyright (c) Microsoft Corporation.
* Licensed under the MIT License.
*/

import { base } from '../base';
import { strings } from '../language';
import { createTextFilter, minFilterableItems } from '../textFilter';
import { TextField } from './textfield';
import { FluentUITypes } from '@msrvida/fluentui-react-cdn-typings';

export const dropdownWidth = 200;

const filterHeight = 32;

export interface IDropdownProps extends FluentUITypes.IDropdownProps {
    collapseLabel?: boolean;
    /** Show a text box above the options to filter them, when there are enough options to need it. */
    filterable?: boolean;
}

function isSelectable(option: FluentUITypes.IDropdownOption) {
    const { DropdownMenuItemType } = base.fluentUI;
    return option.itemType !== DropdownMenuItemType.Header && option.itemType !== DropdownMenuItemType.Divider;
}

/**
 * Hide the options which do not match. Options are never removed, because Fluent UI identifies them by index.
 */
function hideUnmatched(options: FluentUITypes.IDropdownOption[], filter: string) {
    const matches = createTextFilter(filter);
    const result = options.map(option => ({ ...option, hidden: option.hidden || !isSelectable(option) || !matches(option.text) }));
    //a header is visible when any option beneath it is visible
    let anyVisible = false;
    for (let i = result.length - 1; i >= 0; i--) {
        if (isSelectable(result[i])) {
            anyVisible = anyVisible || !result[i].hidden;
        } else {
            if (result[i].itemType === base.fluentUI.DropdownMenuItemType.Header) {
                result[i].hidden = !anyVisible;
            }
            anyVisible = false;
        }
    }
    return result;
}

export function Dropdown(props: IDropdownProps) {
    const { collapseLabel, filterable, ...newProps } = props;
    const [filter, setFilter] = base.react.useState('');
    const inputRef = base.react.useRef<FluentUITypes.ITextField>(null);
    const listRef = base.react.useRef<HTMLDivElement>(null);
    const inputWasFocused = base.react.useRef(false);
    const unfilteredHeight = base.react.useRef<number>(undefined);

    let selectedKey: string | number = null;
    if (newProps.options && newProps.options.length > 1) {
        const selectedOptions = newProps.options.filter(option => option.selected);
        if (selectedOptions && selectedOptions.length > 0) {
            selectedKey = selectedOptions[0].key;
        }
    }
    if (collapseLabel) {
        newProps.onRenderTitle = ((a, b) => {
            return (
                <span>
                    {newProps.label}: {(a[0] as FluentUITypes.IDropdownOption).text}
                </span>
            );
        });
    }

    if (filterable && newProps.options && newProps.options.filter(isSelectable).length >= minFilterableItems) {
        const isFiltering = !!filter.trim();

        /** Get the option to move to from the text box: the first match, or relative to the selection when not filtering. */
        const getTarget = (offset: number) => {
            const buttons = Array.from(listRef.current.querySelectorAll<HTMLButtonElement>('button[role=option]'))
                .filter(button => !button.disabled && button.offsetParent !== null);
            const selectedIndex = isFiltering ? -1 : buttons.findIndex(button => button.getAttribute('aria-selected') === 'true');
            return selectedIndex < 0 ? buttons[0] : buttons[selectedIndex + offset] || buttons[selectedIndex];
        };

        const onInputKeyDown = (e: React.KeyboardEvent) => {
            if (e.key === 'Escape' || e.key === 'Tab' || e.altKey || e.metaKey) {
                //the dropdown closes itself
                return;
            }
            //other keys are for editing text, do not let the dropdown use them for navigation
            e.stopPropagation();
            if (e.nativeEvent.isComposing) {
                //keys are choosing a candidate in an input method editor
                return;
            }
            switch (e.key) {
                case 'Enter':
                    e.preventDefault();
                    getTarget(0)?.click();
                    break;
                case 'ArrowDown':
                    e.preventDefault();
                    getTarget(1)?.focus();
                    break;
                case 'ArrowUp':
                    e.preventDefault();
                    getTarget(-1)?.focus();
                    break;
            }
        };

        const onListFocus = (e: React.FocusEvent) => {
            if (!inputWasFocused.current) {
                //Fluent UI focuses the selected option when opening, which scrolls it into view. Then allow typing immediately.
                e.stopPropagation();
                inputRef.current?.focus();
            }
        };

        const onListKeyDown = (e: React.KeyboardEvent) => {
            if (e.ctrlKey || e.altKey || e.metaKey) return;
            if (e.key === 'Backspace' || (e.key.length === 1 && e.key !== ' ')) {
                //the text box receives this key, since it has focus before the default action
                e.stopPropagation();
                inputRef.current?.focus();
            }
        };

        newProps.onRenderList = (listProps, defaultRender) => {
            const options = isFiltering ? hideUnmatched(listProps.options, filter) : listProps.options;
            const noMatches = isFiltering && !options.some(option => isSelectable(option) && !option.hidden);
            return (
                //keep the height while filtering, otherwise the callout repositions and the text box moves during typing
                <div style={{ minHeight: isFiltering ? unfilteredHeight.current : undefined }}>
                    <TextField
                        componentRef={inputRef}
                        ariaLabel={strings.labelFilterOptions}
                        autoComplete="off"
                        iconProps={{ iconName: 'Search' }}
                        placeholder={strings.labelFilterOptions}
                        styles={{ root: { position: 'sticky', top: 0, zIndex: 1 } }}
                        value={filter}
                        onChange={(e, value) => {
                            if (!isFiltering) {
                                unfilteredHeight.current = listRef.current.closest('.ms-Callout-main')?.clientHeight;
                            }
                            setFilter(value || '');
                        }}
                        onFocus={() => { inputWasFocused.current = true; }}
                        onKeyDown={onInputKeyDown}
                    />
                    <div
                        ref={listRef}
                        onFocus={onListFocus}
                        onKeyDown={onListKeyDown}
                        //Fluent UI moves focus to the option under the mouse, which would interrupt typing
                        onMouseMoveCapture={e => e.stopPropagation()}
                    >
                        {defaultRender({ ...listProps, options })}
                    </div>
                    <div role="status">
                        {noMatches && <div style={{ padding: 8 }}>{strings.labelFilterNoMatches}</div>}
                    </div>
                </div>
            );
        };
        newProps.onDismiss = () => {
            inputWasFocused.current = false;
            setFilter('');
            props.onDismiss && props.onDismiss();
        };
        //keep options from scrolling beneath the text box
        const option = { scrollMarginTop: filterHeight };
        newProps.styles = { dropdownItem: option, dropdownItemSelected: option };
    }

    return (
        <base.fluentUI.Dropdown
            dropdownWidth={dropdownWidth}
            {...newProps}
            label={collapseLabel ? null : newProps.label}
            selectedKey={selectedKey}
        />
    );
}
