import React from 'react';

const STORAGE_KEY = 'sanctuary.v2';

function backupAndReset() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) localStorage.setItem(`${STORAGE_KEY}.backup.${Date.now()}`, raw);
    localStorage.removeItem(STORAGE_KEY);
  } catch { /* storage may be blocked */ }
  window.location.reload();
}

// Recovery screen: shown for a render crash or unreadable saved data.
export default function Recovery({ error, warning, onContinue }) {
  const storageIssue = !error && warning === 'storage_unreadable';
  const title = storageIssue
    ? 'មិនអាចអានទិន្នន័យបានទេ · Saved data could not be read'
    : 'មានបញ្ហាមិនបានរំពឹងទុក · Something went off the path';
  const kmBody = storageIssue
    ? 'ទិន្នន័យដែលបានរក្សាទុកមិនអាចអានបានទេ។ យើងបានរក្សាច្បាប់ចម្លងបម្រុង ហើយកម្មវិធីចាប់ផ្តើមពីលំនាំដើមវិញ។ អ្នកអាចបន្តបានដោយសុវត្ថិភាព។'
    : 'វិហារសិក្សាជួបបញ្ហាមិនបានរំពឹងទុក។ ទិន្នន័យរបស់អ្នកមិនបានប្រែប្រួលទេ។ សូមផ្ទុកឡើងវិញដើម្បីបន្ត។';
  const enBody = storageIssue
    ? 'The saved data could not be read. A backup copy was kept and the app started from defaults. You can continue safely.'
    : 'The sanctuary hit an unexpected problem. Your saved data was not changed. Reload to continue.';
  return (
    <div className="recovery">
      <div className="card" role="alert" style={{ maxWidth: 560, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center' }}>
        <div className="icon-circle" style={{ width: 56, height: 56 }}><span style={{ fontSize: 26 }}>⚠</span></div>
        <h1 style={{ fontSize: '1.6rem' }}>{title}</h1>
        <p>{kmBody}</p>
        <p>{enBody}</p>
        {error ? <code className="tiny muted" style={{ wordBreak: 'break-word' }}>{(() => { try { const parsed = JSON.parse(String(error.message || error)); return parsed.error || String(error.message || error); } catch { return String(error.message || error); } })()}</code> : null}
        <div className="row wrap center" style={{ gap: 10 }}>
          {storageIssue ? (
            <>
              <button className="btn btn-primary" onClick={() => onContinue?.()}>បន្តដោយលំនាំដើម · Continue with defaults</button>
              <button className="btn" onClick={() => window.location.reload()}>ផ្ទុកឡើងវិញ · Reload</button>
            </>
          ) : (
            <>
              <button className="btn btn-primary" onClick={() => window.location.reload()}>ផ្ទុកឡើងវិញ · Reload</button>
              <button className="btn" onClick={backupAndReset}>រក្សាទុកច្បាប់ចម្លង និងចាប់ផ្តើមឡើងវិញ · Backup and reset defaults</button>
            </>
          )}
        </div>
        {storageIssue ? <p className="tiny muted">{`Backup key: ${STORAGE_KEY}.backup.<timestamp>`}</p> : null}
      </div>
    </div>
  );
}
