import React, { useEffect, useRef, useState } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Checkbox, CheckboxIndicator } from '@ui-sdk/react/checkbox'
import { Input } from '@ui-sdk/react/input'
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, FolderOpen, LockKeyhole, Orbit } from 'lucide-react'

async function post(url, body) {
  const response = await fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }).catch(() => { throw Error('Can’t reach Studio. Check the local server and try again.') })
  const result = await response.json()
  if (result.error || !response.ok) throw Error(result.error || 'Couldn’t open that folder.')
  return result
}

export function Setup({ adding, canBrowse, onExplore, onFinish, onCancel }) {
  const [path, edit] = useState('')
  const [github, setGithub] = useState(false)
  const [repositories, setRepositories] = useState('')
  const source = github ? repositories : path
  const [review, setReview] = useState(null)
  const [selected, select] = useState([])
  const [pending, wait] = useState('')
  const [error, warn] = useState('')
  const heading = useRef(null)
  const input = useRef(null)
  const available = review?.projects.filter(p => !p.existing) || []

  useEffect(() => {
    if (review) heading.current.focus()
  }, [review])

  async function run(action, task) {
    if (pending) return
    wait(action)
    warn('')
    try { await task() }
    catch (e) { warn(e.message) }
    finally { wait('') }
  }
  function browse() {
    run('browse', async () => {
      const result = await post('/api/browse', {})
      if (result.path) edit(result.path)
      input.current.focus()
    })
  }
  function next(event) {
    event.preventDefault()
    if (review) {
      if (selected.length) run('save', async () => onFinish(await post('/api', { path: review.paths || review.root, selected })))
    } else if (source.trim()) {
      run('preview', async () => {
        const result = github ? await post('/api/github', { repositories }) : await post('/api/preview', { path })
        select(result.projects.filter(p => !p.existing).map(p => p.key))
        setReview(result)
      })
    }
  }
  function back() {
    setReview(null)
    warn('')
    requestAnimationFrame(() => input.current?.focus())
  }

  return <section className="setup" aria-labelledby="setup-title">
    <form onSubmit={next} aria-busy={!!pending}>
      <div className="steps"><span/><span className={review ? '' : 'future'}/>Step {review ? 2 : 1} of 2</div>
      <h1 id="setup-title" ref={heading} tabIndex={-1}>
        {review ? 'Choose your projects' : adding ? 'Add projects' : 'What code should your world focus on?'}
      </h1>
      {review ? <>
        <p>{available.length ? 'Choose the projects that belong together in your studio.' : 'Everything here is already on your dashboard.'}</p>
        <div className="selection">
          <span title={review.root}>{review.root.split('/').pop()}</span>
          {available.length > 0 && <span aria-live="polite">{selected.length} selected</span>}
          {available.length > 1 && <Button type="button" disabled={!!pending}
            onClick={() => select(selected.length === available.length ? [] : available.map(p => p.key))}>
            {selected.length === available.length ? 'Clear all' : 'Select all'}
          </Button>}
        </div>
        <div className="choices" role="group" aria-label="Projects">
          {review.projects.map(p => <label key={p.key} title={p.root}>
            <Checkbox checked={p.existing || selected.includes(p.key)} disabled={p.existing || !!pending}
              onCheckedChange={checked => select(list => checked ? [...list, p.key] : list.filter(k => k !== p.key))}>
              <CheckboxIndicator><Check aria-hidden="true"/></CheckboxIndicator>
            </Checkbox>
            <span>{p.name}{review.paths && <span className="dirname">{p.root.split('/').slice(-2).join('/')}</span>}{!review.paths && p.root !== review.root && p.name !== p.root.split('/').pop() &&
              <span className="dirname">{p.root.split('/').pop()}</span>}</span>
            <span>{p.existing ? 'Added' : { web: 'Web', ios: 'iOS', folder: 'Folder' }[p.platform]}</span>
          </label>)}
        </div>
      </> : <>
        <p>{adding ? 'Choose another repo or project group for your studio.' : 'Start with one repo or a group of related projects. This template is yours to customize, from the dashboard to every room in Mirage.'}</p>
        <div className="source" role="group" aria-label="Project source">
          {['Local folder', 'GitHub'].map((label, i) => <Button type="button" key={label}
            aria-pressed={github === !!i} disabled={!!pending}
            onClick={() => { setGithub(!!i); warn('') }}>{label}</Button>)}
        </div>
        {github ? <>
          <label htmlFor="repositories">Public GitHub repos · one per line</label>
          <textarea id="repositories" ref={input} rows={3} spellCheck={false} autoComplete="off"
            placeholder={'https://github.com/owner/repo\nowner/another-repo'} value={repositories}
            readOnly={!!pending} aria-describedby="privacy"
            onChange={e => { setRepositories(e.target.value); warn('') }}/>
          <div id="privacy"><LockKeyhole/>Studio downloads or reuses copies in ~/Work Studio Sources. For private repos, choose a local folder.</div>
        </> : <>
        <label htmlFor="workspace">Workspace folder</label>
        <div className="folder-field">
          <Input ref={input} id="workspace" placeholder="~/Documents/Projects" value={path}
            spellCheck={false} autoComplete="off" readOnly={!!pending} aria-describedby="privacy"
            onValueChange={value => { edit(value); warn('') }}/>
          {canBrowse && <Button type="button" onClick={browse} disabled={!!pending}>
            <FolderOpen/>{pending === 'browse' ? 'Choosing…' : 'Browse'}
          </Button>}
        </div>
        <div id="privacy"><LockKeyhole/>Choose a repo or a folder of projects. Setup reads local details only.</div>
        </>}
      </>}
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        {review && <Button type="button" onClick={back} disabled={!!pending}><ArrowLeft/>Back</Button>}
        {adding && !review && <Button type="button" onClick={onCancel} disabled={!!pending}>Cancel</Button>}
        {review && !available.length ? <Button type="button" className="primary" onClick={onCancel}>Return to dashboard</Button> :
        <Button type="submit" className="primary" disabled={!!pending || (review ? !selected.length : !source.trim())}>
          {pending === 'save' ? 'Saving…' : pending === 'preview' ? (github ? 'Opening repos…' : 'Checking…') : review ? 'Open dashboard' : github ? 'Clone & review' : 'Review projects'}<ArrowRight/>
        </Button>}
      </div>
    </form>
    <div className="lounge">
      <img src="/mirage-lounge.jpg" alt="Sunset in the Mirage lounge" width="1050" height="1230"/>
      <Button type="button" disabled={!!pending} onClick={onExplore}><Orbit/>Explore Mirage<ArrowUpRight/></Button>
    </div>
  </section>
}
