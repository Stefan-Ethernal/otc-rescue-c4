import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type DragEvent, useRef, useState } from 'react';
import { Link } from 'react-router';
import { IMPORT_HEADER, IMPORT_MAX_CLIENTS } from '../../../shared/contract';
import { api, ApiError } from '../api';
import { Notice, PageHeader } from '../components/ui';

interface ChosenFile {
  name: string;
  content: ArrayBuffer;
}

export function ImportPage() {
  const client = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<ChosenFile | null>(null);
  const [readError, setReadError] = useState(false);
  const [isOver, setIsOver] = useState(false);
  const upload = useMutation({
    mutationFn: (chosen: ChosenFile) => api.importClients(chosen.content),
    onSuccess: () => {
      setFile(null);
      void client.invalidateQueries({ queryKey: ['clients'] });
    },
  });

  const choose = async (chosen: File | undefined) => {
    if (!chosen || upload.isPending) return;
    upload.reset();
    setReadError(false);
    try {
      // Read now: a browser refuses to send a file that was saved again after it was chosen.
      setFile({ name: chosen.name, content: await chosen.arrayBuffer() });
    } catch {
      setFile(null);
      setReadError(true);
    }
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setIsOver(false);
    void choose(event.dataTransfer.files[0]);
  };

  const { error, data: result } = upload;
  const lineErrors = error instanceof ApiError ? error.lineErrors : [];
  return (
    <>
      <PageHeader
        title="Import clients"
        intro="Upload a CSV file. Known ids are updated, new ones are added. When any line is wrong, nothing is imported."
      />
      <div className="columns">
        <section className="card">
          <div
            className={`drop-zone${isOver ? ' is-over' : ''}`}
            onDragOver={(event) => {
              event.preventDefault();
              setIsOver(true);
            }}
            onDragLeave={() => setIsOver(false)}
            onDrop={onDrop}
          >
            <label htmlFor="client-file">CSV file</label>
            <input
              id="client-file"
              ref={inputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => {
                void choose(event.target.files?.[0]);
                // So that choosing the same, repaired file again is noticed.
                event.target.value = '';
              }}
            />
            <button type="button" className="button" onClick={() => inputRef.current?.click()}>
              Choose a file
            </button>
            <p className="muted">{file ? file.name : 'or drop it here'}</p>
          </div>
          <button
            type="button"
            className="button button-primary"
            disabled={!file || upload.isPending}
            onClick={() => file && upload.mutate(file)}
          >
            {upload.isPending ? 'Importing…' : 'Import'}
          </button>
          {readError && (
            <Notice kind="error">The file cannot be read. Please choose it again.</Notice>
          )}
          {result && (
            <Notice kind="success" title="The file was imported.">
              {result.created} added, {result.updated} updated.{' '}
              <Link to="/clients">See the clients</Link>
            </Notice>
          )}
          {error && (
            <Notice
              kind="error"
              title={lineErrors.length > 0 ? error.message : 'Nothing was imported.'}
            >
              {lineErrors.length > 0
                ? 'Repair these lines and choose the file again. Line 1 is the header.'
                : error.message}
            </Notice>
          )}
        </section>
        <section className="card">
          <h2>The file</h2>
          <p>
            UTF-8, separated by commas or, as Excel does it in some countries, by semicolons, with
            this first line and then one line for each of up to{' '}
            {IMPORT_MAX_CLIENTS.toLocaleString('en')} clients:
          </p>
          {/* Focusable, so that the keyboard can scroll it where it is too wide. */}
          <pre tabIndex={0}>
            {IMPORT_HEADER.join(',')}
            {'\n'}client-01,&quot;Alder, Quay &amp; Co&quot;,DE,2028-12-31,team-north
          </pre>
          <ul>
            <li>In Excel, save it as “CSV UTF-8”. The plain “CSV” spoils letters like ü.</li>
            <li>The jurisdiction is a country code of two capital letters.</li>
            <li>The consent is valid through the day given, in UTC.</li>
            <li>The team is team-north or team-south. A client cannot change teams.</li>
          </ul>
        </section>
      </div>
      {lineErrors.length > 0 && (
        <section className="section">
          <h2>Wrong lines</h2>
          <div className="table-frame">
            <table className="error-table">
              <thead>
                <tr>
                  <th className="number">Line</th>
                  <th>What is wrong</th>
                </tr>
              </thead>
              <tbody>
                {lineErrors.map(({ line, message }) => (
                  <tr key={line}>
                    <td className="number">{line}</td>
                    <td className="wrap">{message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
