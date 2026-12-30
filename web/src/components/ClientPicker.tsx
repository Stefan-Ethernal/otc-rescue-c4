import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import type { ClientDto } from '../../../shared/contract';
import { searchKey } from '../../../shared/search';

/** Finds a client by typing part of the name or the id. There can be a thousand, too many for a plain list. */
export function ClientPicker({
  clients,
  value,
  onChange,
  ...input
}: {
  clients: ClientDto[];
  value: string;
  onChange: (id: string) => void;
  id: string;
  'aria-describedby': string | undefined;
  'aria-invalid': boolean;
}) {
  const selected = clients.find((c) => c.id === value);
  const [typed, setTyped] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  const isOpen = typed !== null;
  const wanted = searchKey((typed ?? '').trim());
  const matches = isOpen
    ? clients.filter(
        (c) => searchKey(c.name).includes(wanted) || c.id.toLowerCase().includes(wanted),
      )
    : [];
  const listId = `${input.id}-list`;

  useEffect(() => {
    listRef.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const open = (text: string) => {
    setTyped(text);
    setActive(0);
  };
  const choose = (client: ClientDto) => {
    onChange(client.id);
    setTyped(null);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) return open('');
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive(Math.min(Math.max(active + step, 0), Math.max(matches.length - 1, 0)));
    } else if (event.key === 'Enter' && isOpen) {
      event.preventDefault();
      if (matches[active]) choose(matches[active]);
    } else if (event.key === 'Escape') {
      setTyped(null);
    }
  };

  return (
    <div className="picker">
      <input
        {...input}
        type="text"
        role="combobox"
        aria-expanded={isOpen}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={isOpen && matches[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        placeholder="Type a name"
        value={typed ?? selected?.name ?? ''}
        onChange={(event) => {
          onChange('');
          open(event.target.value);
        }}
        onClick={() => !isOpen && open('')}
        onKeyDown={onKeyDown}
        onBlur={() => setTyped(null)}
      />
      {isOpen && (
        <ul className="picker-list" id={listId} role="listbox" aria-label="Clients" ref={listRef}>
          {matches.map((client, index) => (
            <li
              key={client.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              // Before the input loses the focus, which closes the list.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(client)}
              onMouseMove={() => setActive(index)}
            >
              <span>{client.name}</span>
              <span className={client.consentValid ? 'muted' : 'text-danger'}>
                {client.consentValid ? client.jurisdiction : 'No valid consent'}
              </span>
            </li>
          ))}
          {matches.length === 0 && (
            <li className="muted" role="option" aria-selected={false} aria-disabled="true">
              No client matches
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
