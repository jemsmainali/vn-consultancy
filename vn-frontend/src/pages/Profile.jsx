import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth'
import { fetchMyIdPhoto, fetchMyPhoto, updateProfile, uploadMyIdPhoto, uploadProfilePhoto } from '../api'
import { Card, Input, Select, Btn, Err, Icon, PageHeader, StatusBadge, initials } from '../ui'

const NEPAL_PHONE = /^(?:9[78][0-9]{8}|\+9779[78][0-9]{8})$/
const INTERNATIONAL_PHONE = /^\+[1-9][0-9]{6,14}$/
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const REQUIRE_ID_PHOTOS = import.meta.env.VITE_REQUIRE_ID_PHOTOS === 'true'
const REQUIRE_PHONE = import.meta.env.VITE_REQUIRE_PHONE !== 'false'
const normalizePhone = (value) => {
  const phone = value.trim().replace(/[ -]/g, '')
  return phone && (NEPAL_PHONE.test(phone) || INTERNATIONAL_PHONE.test(phone)) ? phone : ''
}

const ROLE_LABEL = {
  student: 'Student', principal: 'Principal', agent: 'Agent', parent: 'Parent/Guardian',
  other: 'Other', consultancy_staff: 'VN Group Staff',
}

const GENDERS = ['Male', 'Female', 'Other']
const COURSE_LEVELS = ["Bachelor's", "Master's", 'PhD', 'Diploma', 'Language Course', 'Other']

function Item({ label, editing, children, value, locked = false, span = false }) {
  return (
    <div className={`profile-item${locked ? ' profile-item--locked' : ''}${span ? ' profile-span' : ''}`}>
      <dt>{label}</dt>
      <dd>
        {editing && !locked ? children : <>
          {locked && <Icon name="lock" />}
          {value || <span className="text-navy/40">—</span>}
        </>}
      </dd>
    </div>
  )
}

export default function Profile() {
  const { user, refresh } = useAuth()
  const [photoUrl, setPhotoUrl] = useState(null)
  const [idPhotoUrls, setIdPhotoUrls] = useState({ front: null, back: null })
  const [editing, setEditing] = useState(false)
  const [f, setF] = useState({
    full_name: '', gender: '', citizenship: '', passport_number: '', phone: '',
    target_course_level: '', target_field: '', target_country: '',
    parent_name: '', parent_phone: '', parent_email: '',
  })
  const [newPhoto, setNewPhoto] = useState(null)
  const [preview, setPreview] = useState(null)
  const [newIdPhotos, setNewIdPhotos] = useState({ front: null, back: null })
  const [idPreviews, setIdPreviews] = useState({ front: null, back: null })
  const fetchedImageUrls = useRef(new Set())
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([fetchMyPhoto(), fetchMyIdPhoto('front'), fetchMyIdPhoto('back')]).then((urls) => {
      if (!active) {
        urls.filter(Boolean).forEach((url) => URL.revokeObjectURL(url))
        return
      }
      urls.filter(Boolean).forEach((url) => fetchedImageUrls.current.add(url))
      setPhotoUrl(urls[0])
      setIdPhotoUrls({ front: urls[1], back: urls[2] })
    })
    return () => {
      active = false
    }
  }, [])
  useEffect(() => () => {
    fetchedImageUrls.current.forEach((url) => URL.revokeObjectURL(url))
    fetchedImageUrls.current.clear()
  }, [])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
  useEffect(() => () => {
    Object.values(idPreviews).filter(Boolean).forEach((url) => URL.revokeObjectURL(url))
  }, [idPreviews])
  useEffect(() => {
    if (user) {
      setF({
        full_name: user.full_name || '',
        phone: user.phone || '',
        gender: user.gender || '',
        citizenship: user.citizenship || '',
        passport_number: user.passport_number || '',
        target_course_level: user.target_course_level || '',
        target_field: user.target_field || '',
        target_country: user.target_country || '',
        parent_name: user.parent_name || '',
        parent_phone: user.parent_phone || '',
        parent_email: user.parent_email || '',
      })
    }
  }, [user])

  if (!user) return null
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const onPhoto = (e) => {
    const file = e.target.files?.[0]
    setErr('')
    if (!file) return
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) { setErr('Photo must be JPEG, PNG or WebP.'); return }
    if (file.size > MAX_IMAGE_BYTES) { setErr('Each photo must be 5 MB or smaller.'); return }
    setNewPhoto(file)
    setPreview(URL.createObjectURL(file))
  }

  const onIdPhoto = (side) => (e) => {
    const file = e.target.files?.[0]
    setErr('')
    if (!file) return
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) { setErr('Photo must be JPEG, PNG or WebP.'); e.target.value = ''; return }
    if (file.size > MAX_IMAGE_BYTES) { setErr('Each photo must be 5 MB or smaller.'); e.target.value = ''; return }
    setNewIdPhotos((current) => ({ ...current, [side]: file }))
    setIdPreviews((current) => ({ ...current, [side]: URL.createObjectURL(file) }))
  }

  const save = async () => {
    setBusy(true); setErr('')
    try {
      if (f.phone.trim() && !normalizePhone(f.phone)) throw new Error('Enter a valid phone number.')
      await updateProfile({
        phone: normalizePhone(f.phone) || null,
        full_name: f.full_name,
        gender: f.gender || null,
        citizenship: f.citizenship || null,
        passport_number: f.passport_number || null,
        target_course_level: f.target_course_level || null,
        target_field: f.target_field || null,
        target_country: f.target_country || null,
        parent_name: f.parent_name || null,
        parent_phone: f.parent_phone || null,
        parent_email: f.parent_email || null,
      })
      if (newPhoto) await uploadProfilePhoto(newPhoto)
      if (newIdPhotos.front) await uploadMyIdPhoto('front', newIdPhotos.front)
      if (newIdPhotos.back) await uploadMyIdPhoto('back', newIdPhotos.back)
      await refresh()
      if (newPhoto || newIdPhotos.front || newIdPhotos.back) {
        const [nextPhotoUrl, nextFrontUrl, nextBackUrl] = await Promise.all([
          newPhoto ? fetchMyPhoto() : Promise.resolve(photoUrl),
          newIdPhotos.front ? fetchMyIdPhoto('front') : Promise.resolve(idPhotoUrls.front),
          newIdPhotos.back ? fetchMyIdPhoto('back') : Promise.resolve(idPhotoUrls.back),
        ])
        ;[nextPhotoUrl, nextFrontUrl, nextBackUrl].filter(Boolean).forEach((url) => fetchedImageUrls.current.add(url))
        setPhotoUrl(nextPhotoUrl)
        setIdPhotoUrls({ front: nextFrontUrl, back: nextBackUrl })
      }
      setNewPhoto(null); setPreview(null); setNewIdPhotos({ front: null, back: null }); setIdPreviews({ front: null, back: null }); setEditing(false)
    } catch (x) { setErr(x.message) }
    setBusy(false)
  }

  const cancel = () => {
    setF({
      full_name: user.full_name || '', gender: user.gender || '',
      phone: user.phone || '',
      citizenship: user.citizenship || '', passport_number: user.passport_number || '',
      target_course_level: user.target_course_level || '', target_field: user.target_field || '',
      target_country: user.target_country || '', parent_name: user.parent_name || '',
      parent_phone: user.parent_phone || '', parent_email: user.parent_email || '',
    })
    setNewPhoto(null); setPreview(null); setNewIdPhotos({ front: null, back: null }); setIdPreviews({ front: null, back: null }); setErr(''); setEditing(false)
  }

  const showStudy = user.role === 'student' || user.target_course_level || user.target_field || user.target_country
  const avatar = preview || photoUrl

  return (
    <div className="mx-auto max-w-4xl ui-stack">
      <PageHeader
        eyebrow="Account"
        title="My profile"
        description="Keep your details up to date so the VN Group team can prepare your applications accurately."
        actions={!editing && <Btn type="button" onClick={() => setEditing(true)}><Icon name="edit" />Edit profile</Btn>}
      />
      <Err msg={err} />

      <Card className="profile-hero">
        <div className="profile-hero-band" aria-hidden="true" />
        <div className="profile-hero-body">
          <div className="profile-avatar">
            {avatar ? <img src={avatar} alt={user.full_name} /> : <span aria-hidden="true">{initials(user.full_name)}</span>}
          </div>
          <div className="profile-identity">
            <h2 className="profile-name">{user.full_name}</h2>
            <div className="profile-meta">
              <StatusBadge tone="gold">{ROLE_LABEL[user.role]}</StatusBadge>
              <span>{user.email}</span>
              <span>Member since {new Date(user.created_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span>
            </div>
          </div>
          {editing && (
            <label className="ui-btn ui-btn--secondary profile-photo-btn">
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onPhoto} className="sr-only" />
              <Icon name="upload" />{avatar ? 'Change photo' : 'Add photo'}
            </label>
          )}
        </div>
      </Card>

      <Card>
        <div className="ui-section-head">
          <div>
            <h2 className="ui-section-title">Citizenship/NID photos</h2>
            <p className="ui-section-text">Only you and authorised VN Group staff can view these private photos.</p>
          </div>
        </div>
        <div className="profile-grid">
          {['front', 'back'].map((side) => {
            const src = idPreviews[side] || idPhotoUrls[side]
            const hasPhoto = side === 'front' ? user.has_id_front : user.has_id_back
            return <div className="profile-item" key={side}>
              <strong>Citizenship/NID {side}</strong>
              {src ? <img className="profile-id-preview" src={src} alt={`Citizenship/NID ${side} preview`} /> : <p>{hasPhoto ? 'Photo preview unavailable.' : 'No photo uploaded.'}</p>}
              {(user.role === 'other' || (REQUIRE_ID_PHOTOS && user.role !== 'student')) && !hasPhoto && <p className="auth-hint">Required</p>}
              {editing && <label className="ui-btn ui-btn--secondary profile-photo-btn">
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onIdPhoto(side)} className="sr-only" />
                <Icon name="upload" />{src ? 'Replace photo' : 'Upload photo'}
              </label>}
              {newIdPhotos[side] && <p className="auth-hint">Each photo must be 5 MB or smaller.</p>}
            </div>
          })}
        </div>
      </Card>

      <Card>
        <div className="ui-section-head">
          <div>
            <h2 className="ui-section-title">Personal information</h2>
            <p className="ui-section-text">Fields with a lock icon can only be changed by VN Group staff.</p>
          </div>
        </div>
        <dl className="profile-grid">
          <Item label="Full name" editing={editing} value={user.full_name}>
            <Input aria-label="Full name" value={f.full_name} onChange={set('full_name')} />
          </Item>
          <Item label="Email" locked value={user.email} />
          <Item label="Phone number" editing={editing} value={user.phone || 'Add your phone number'}>
            {REQUIRE_PHONE && !user.phone && <p className="auth-hint">Add your phone number to your profile.</p>}
            <Input aria-label="Phone number" type="tel" inputMode="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} placeholder="Use your own active number" />
          </Item>
          <Item label="National ID" locked value={user.national_id} />
          <Item label="Date of birth" locked value={user.date_of_birth ? new Date(user.date_of_birth).toLocaleDateString() : ''} />
          <Item label="Gender" editing={editing} value={user.gender}>
            <Select aria-label="Gender" value={f.gender} onChange={set('gender')}>
              <option value="">Not specified</option>
              {GENDERS.map((g) => <option key={g} value={g}>{g}</option>)}
            </Select>
          </Item>
          <Item label="Citizenship / Nationality" editing={editing} value={user.citizenship}>
            <Input aria-label="Citizenship / Nationality" value={f.citizenship} onChange={set('citizenship')} />
          </Item>
          <Item label="Passport number" editing={editing} value={user.passport_number}>
            <Input aria-label="Passport number" value={f.passport_number} onChange={set('passport_number')} />
          </Item>
          <Item label="Member since" locked value={new Date(user.created_at).toLocaleDateString()} />
        </dl>
      </Card>

      {showStudy && (
        <Card>
          <div className="ui-section-head">
            <div>
              <h2 className="ui-section-title">Study plans</h2>
              <p className="ui-section-text">Helps your counsellor shortlist courses and destinations.</p>
            </div>
          </div>
          <dl className="profile-grid">
            <Item label="Intended course level" editing={editing} value={user.target_course_level}>
              <Select aria-label="Intended course level" value={f.target_course_level} onChange={set('target_course_level')}>
                <option value="">Not decided yet</option>
                {COURSE_LEVELS.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Item>
            <Item label="Field of study" editing={editing} value={user.target_field}>
              <Input aria-label="Field of study" value={f.target_field} onChange={set('target_field')} />
            </Item>
            <Item label="Target country" editing={editing} value={user.target_country} span>
              <Input aria-label="Target country" value={f.target_country} onChange={set('target_country')} />
            </Item>
          </dl>
        </Card>
      )}

      <Card>
        <div className="ui-section-head">
          <div>
            <h2 className="ui-section-title">Parent / guardian details</h2>
            <p className="ui-section-text">A contact we can reach about your application.</p>
          </div>
        </div>
        <dl className="profile-grid">
          <Item label="Name" editing={editing} value={user.parent_name}>
            <Input aria-label="Parent or guardian name" value={f.parent_name} onChange={set('parent_name')} />
          </Item>
          <Item label="Phone" editing={editing} value={user.parent_phone}>
            <Input aria-label="Parent or guardian phone" value={f.parent_phone} onChange={set('parent_phone')} />
          </Item>
          <Item label="Email" editing={editing} value={user.parent_email} span>
            <Input aria-label="Parent or guardian email" type="email" value={f.parent_email} onChange={set('parent_email')} />
          </Item>
        </dl>
      </Card>

      {editing && (
        <div className="profile-actions">
          <p>You&apos;re editing your profile.</p>
          <div>
            <Btn type="button" variant="secondary" onClick={cancel} disabled={busy}>Cancel</Btn>
            <Btn type="button" onClick={save} disabled={busy}>
              {busy ? <><span className="ui-spin" aria-hidden="true" />Saving…</> : <><Icon name="check" />Save changes</>}
            </Btn>
          </div>
        </div>
      )}
    </div>
  )
}
