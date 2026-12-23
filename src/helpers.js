import { useEffect, useState } from 'react';

export async function api(url, method = 'GET', body) {
  const res = await fetch('/api' + url, {
    method,
    body: body && JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionStorage.token || ''}`,
    },
  });
  if (res.status === 401 && url !== '/auth/login') {
    sessionStorage.clear();
    location.reload();
  }
  if (!res.ok)
    throw new Error((await res.json().catch(() => ({}))).message || 'Request failed');
  return res.headers.get('content-disposition') ? res : res.json();
}

let notifyFn = () => {};
export const setNotify = (fn) => {
  notifyFn = fn;
};
export const notify = (m) => notifyFn(m);

export const run = async (fn, ok) => {
  try {
    await fn();
    if (ok) notifyFn(ok);
    return true;
  } catch (e) {
    notifyFn(e.message);
    return false;
  }
};

export function useData(url, every) {
  const [data, set] = useState();
  const load = () => run(async () => set(await api(url)));
  useEffect(() => {
    set();
    load();
    const t = every && setInterval(load, every);
    return () => clearInterval(t);
  }, [url]);
  return [data, load];
}

export const qFields = [
  ['title', 'Question title'],
  [
    'resourceName',
    'Resource',
    ['LeetCode', 'GeeksforGeeks', 'HackerRank', 'CodeChef', 'Other'],
  ],
  ['questionNumber', 'Question number'],
];

export const remove = (url, what, reload) =>
  confirm(`Delete ${what}? This also deletes everything under it.`) &&
  run(async () => {
    await api(url, 'DELETE');
    await reload();
  }, 'Deleted');

export const rename = (url, old, reload) => {
  const name = prompt('New name', old);
  if (name)
    run(async () => {
      await api(url, 'PUT', { name });
      await reload();
    }, 'Saved');
};

export const status = (m) =>
  m.done === 0 ? 'Not started' : m.done === m.total ? 'Completed' : 'In progress';

export function download(url, name) {
  run(async () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(await (await api(url)).blob());
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  });
}