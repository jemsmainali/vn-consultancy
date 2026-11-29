import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { Err } from '../ui'
import PasswordInput from '../components/ui/PasswordInput'
import AuthLayout, { AuthAside } from '../components/auth/AuthLayout'
import AuthField from '../components/auth/AuthField'
import AccountNoticeDialog from '../components/auth/AccountNoticeDialog'

const ROLES = [
  { value: 'student', label: 'Student' },
  { value: 'principal', label: 'College/University Principal' },
  { value: 'parent', label: 'Parent / Guardian' },
  { value: 'other', label: 'Other' },
  { value: 'consultancy_staff', label: 'VN Group Staff' },
]
const ROLES_REQUIRING_BANK_DETAILS = new Set(['other']) // keep in sync with app/schemas/user.py
const BANK_FIELDS = ['bank_account_name', 'bank_name', 'bank_account_number', 'bank_nominee_name', 'bank_nominee_phone']
const EMPTY_BANK = { bank_account_name: '', bank_name: '', bank_account_number: '', bank_nominee_name: '', bank_nominee_phone: '' }
const NOMINEE_PHONE = /^\+?\d{7,15}$/ // must match app/schemas/user.py's NOMINEE_PHONE_PATTERN
const BANK_PERSON_NAME = /^[\p{L}\p{N} .,'&()\-]+$/u
const BANK_ACCOUNT_NUMBER_MIN_LENGTH = 8
const BANK_ACCOUNT_NUMBER_MAX_LENGTH = 24

const GENDERS = ['Male', 'Female', 'Other']

const COURSE_LEVELS = ["Bachelor's", "Master's", 'PhD', 'Diploma', 'Language Course', 'Other']

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const REQUIRE_ID_PHOTOS = import.meta.env.VITE_REQUIRE_ID_PHOTOS === 'true'
const REQUIRE_PHONE = import.meta.env.VITE_REQUIRE_PHONE !== 'false'
const NEPAL_PHONE = /^(?:9[78][0-9]{8}|\+9779[78][0-9]{8})$/
const INTERNATIONAL_PHONE = /^\+[1-9][0-9]{6,14}$/
const normalizePhone = (value) => {
  const phone = value.trim().replace(/[ -]/g, '')
  return phone && (NEPAL_PHONE.test(phone) || INTERNATIONAL_PHONE.test(phone)) ? phone : ''
}

function Section({ title, description, children, ...props }) {
  return (
    <section className="auth-section" {...props}>
      <div className="auth-section-head">
        <h2 className="auth-section-title">{title}</h2>
        {description && <p className="auth-section-description">{description}</p>}
      </div>
      {children}
    </section>
  )
}

export default function Register() {
  const nav = useNavigate()
  const [f, setF] = useState({
    full_name: '', email: '', password: '', role: 'student',
    date_of_birth: '', gender: '', citizenship: '', phone: '', referred_by: '',
    target_course_level: '', target_field: '', target_country: '',
    parent_name: '', parent_phone: '', parent_email: '',
    ...EMPTY_BANK,
  })
  const [showParent, setShowParent] = useState(false)
  const [agreed, setAgreed] = useState(false)
  const [photo, setPhoto] = useState(null)
  const [preview, setPreview] = useState(null)
  const [photoErr, setPhotoErr] = useState('')
  const [idFront, setIdFront] = useState(null)
  const [idBack, setIdBack] = useState(null)
  const [idErr, setIdErr] = useState({ front: '', back: '' })
  const [phoneError, setPhoneError] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [noticeOpen, setNoticeOpen] = useState(false)
  const formRef = useRef(null)
  const continueAfterNotice = useRef(false)
  const [bankFieldErrors, setBankFieldErrors] = useState({})
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const bankDetailsVisible = ROLES_REQUIRING_BANK_DETAILS.has(f.role)
  const showSignupIdPhotos = f.role === 'other' || (REQUIRE_ID_PHOTOS && f.role !== 'student')

  useEffect(() => {
    const previousTitle = document.title
    document.title = 'Create an account | VN Group'
    return () => { document.title = previousTitle }
  }, [])

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const setBankField = (key) => (e) => {
    setF((value) => ({ ...value, [key]: e.target.value }))
    setBankFieldErrors((errors) => ({ ...errors, [key]: '' }))
  }

  const changeRole = (e) => {
    setF((value) => ({ ...value, role: e.target.value, ...EMPTY_BANK }))
    setBankFieldErrors({})
  }

  const onIdPhoto = (side) => (e) => {
    const file = e.target.files?.[0]
    const setSide = side === 'front' ? setIdFront : setIdBack
    const fail = (msg) => { setIdErr((v) => ({ ...v, [side]: msg })); setSide(null); e.target.value = '' }
    setIdErr((v) => ({ ...v, [side]: '' }))
    if (!file) { setSide(null); return }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return fail('Photo must be JPEG, PNG or WebP.')
    if (file.size > MAX_IMAGE_BYTES) return fail('Each photo must be 5 MB or smaller.')
    setSide(file)
  }

  const onPhoto = (e) => {
    const file = e.target.files?.[0]
    setPhotoErr('')
    if (!file) { setPhoto(null); setPreview(null); return }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setPhotoErr('Profile photo must be JPEG, PNG or WebP.'); e.target.value = ''; return
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setPhotoErr('Each photo must be 5 MB or smaller.'); e.target.value = ''; return
    }
    setPhoto(file)
    setPreview(URL.createObjectURL(file))
  }

  // Every "Create account" click (or Enter) opens the official-payments notice first, before the
  // browser's required-field check, so it always appears. Nothing is sent until the user continues.
  const openNotice = (e) => {
    e.preventDefault()
    if (!busy) setNoticeOpen(true)
  }

  // After "I understand and continue": once the dialog has closed (and returned focus), run the
  // browser's required-field check, then the existing client validation and submit.
  useEffect(() => {
    if (noticeOpen || !continueAfterNotice.current) return
    continueAfterNotice.current = false
    if (formRef.current?.reportValidity()) submit({ preventDefault() {} })
  }, [noticeOpen]) // eslint-disable-line react-hooks/exhaustive-deps

  // Client validation; when it passes, the account is created.
  const submit = (e) => {
    e.preventDefault(); setErr('')
    if (busy) return
    if (!agreed) { setErr('Please accept the Terms and Conditions to continue.'); return }
    if (!photo) { setErr('Please upload a profile photo.'); return }
    if (REQUIRE_PHONE && !f.phone.trim()) { setPhoneError('Enter your phone number.'); return }
    if (f.phone.trim() && !normalizePhone(f.phone)) { setPhoneError('Enter a valid phone number.'); return }
    setPhoneError('')
    if (showSignupIdPhotos && (!idFront || !idBack)) { setErr('Please upload both the front and the back of your citizenship / National ID card.'); return }
    if (bankDetailsVisible) {
      const accountName = f.bank_account_name.trim().replace(/\s+/g, ' ')
      const nomineeName = f.bank_nominee_name.trim().replace(/\s+/g, ' ')
      const name = f.bank_name.trim()
      const accountNumber = f.bank_account_number.replace(/[ -]/g, '')
      const nextErrors = {}
      const personNameError = (value, label) => {
        if (!value) return `Enter the ${label.toLowerCase()}.`
        if (value.length < 2 || value.length > 100) return `${label} must be 2 to 100 characters.`
        if (!BANK_PERSON_NAME.test(value)) return 'Use letters, numbers, spaces, periods, commas, apostrophes, ampersands, hyphens, and parentheses only.'
        return ''
      }
      const accountNameError = personNameError(accountName, 'Account holder name')
      if (accountNameError) nextErrors.bank_account_name = accountNameError
      const nomineeNameError = personNameError(nomineeName, 'Nominee name')
      if (nomineeNameError) nextErrors.bank_nominee_name = nomineeNameError
      const nomineePhone = f.bank_nominee_phone.replace(/[ -]/g, '')
      if (!nomineePhone) nextErrors.bank_nominee_phone = 'Enter the nominee phone number.'
      else if (!NOMINEE_PHONE.test(nomineePhone)) nextErrors.bank_nominee_phone = 'Enter a valid phone number (7 to 15 digits, optionally starting with +).'
      if (!name) nextErrors.bank_name = 'Enter the bank name.'
      else if (name.length < 2 || name.length > 100) nextErrors.bank_name = 'Bank name must be 2 to 100 characters.'
      else if (!/^[\p{L}\p{N} .&()\-]+$/u.test(name)) nextErrors.bank_name = 'Use letters, numbers, spaces, periods, ampersands, hyphens, and parentheses only.'
      if (!f.bank_account_number.trim()) nextErrors.bank_account_number = 'Enter the bank account number.'
      else if (!/^[0-9]+$/.test(accountNumber)) nextErrors.bank_account_number = 'Enter digits only; spaces and hyphens are allowed while typing.'
      else if (accountNumber.length < BANK_ACCOUNT_NUMBER_MIN_LENGTH || accountNumber.length > BANK_ACCOUNT_NUMBER_MAX_LENGTH) {
        nextErrors.bank_account_number = `Bank account number must be ${BANK_ACCOUNT_NUMBER_MIN_LENGTH} to ${BANK_ACCOUNT_NUMBER_MAX_LENGTH} digits.`
      }
      setBankFieldErrors(nextErrors)
      if (Object.keys(nextErrors).length) return
    }
    createAccount()
  }

  // Runs only after "I understand and continue" in the notice and validation.
  const createAccount = async () => {
    setBusy(true)
    try {
      const formData = new FormData()
      formData.append('full_name', f.full_name)
      formData.append('email', f.email)
      formData.append('password', f.password)
      formData.append('role', f.role)
      const phone = normalizePhone(f.phone)
      if (phone) formData.append('phone', phone)
      formData.append('date_of_birth', f.date_of_birth)
      formData.append('gender', f.gender)
      formData.append('citizenship', f.citizenship)
      formData.append('terms_accepted', 'true')
      if (f.referred_by.trim()) formData.append('referred_by', f.referred_by.trim())
      if (f.role === 'student') {
        if (f.target_course_level) formData.append('target_course_level', f.target_course_level)
        if (f.target_field) formData.append('target_field', f.target_field)
        if (f.target_country) formData.append('target_country', f.target_country)
      }
      if (bankDetailsVisible) {
        formData.append('bank_account_name', f.bank_account_name.trim().replace(/\s+/g, ' '))
        formData.append('bank_name', f.bank_name.trim())
        formData.append('bank_account_number', f.bank_account_number.replace(/[ -]/g, ''))
        formData.append('bank_nominee_name', f.bank_nominee_name.trim().replace(/\s+/g, ' '))
        formData.append('bank_nominee_phone', f.bank_nominee_phone.replace(/[ -]/g, ''))
      }
      if (showParent) {
        if (f.parent_name) formData.append('parent_name', f.parent_name)
        if (f.parent_phone) formData.append('parent_phone', f.parent_phone)
        if (f.parent_email) formData.append('parent_email', f.parent_email)
      }
      formData.append('photo', photo)
      if (showSignupIdPhotos && idFront) formData.append('id_front', idFront)
      if (showSignupIdPhotos && idBack) formData.append('id_back', idBack)

      await api('/auth/register', { method: 'POST', body: formData })
      setF((value) => ({ ...value, ...EMPTY_BANK }))
      setBankFieldErrors({})
      nav('/check-inbox?sent=1&email=' + encodeURIComponent(f.email.trim().toLowerCase()))
    } catch (x) {
      // 502: the account was created but the verification email could not be sent.
      if (x.status === 502) return nav('/check-inbox?mailerr=1&email=' + encodeURIComponent(f.email.trim().toLowerCase()))
      setErr(x.message)
      if (x.fieldErrors) setBankFieldErrors((current) => ({ ...current, ...Object.fromEntries(BANK_FIELDS.map((key) => [key, x.fieldErrors[key] || ''])) }))
    }
    setBusy(false)
  }

  return (
    <AuthLayout
      variant="register"
      aside={(
        <AuthAside
          eyebrow="Create your VN Group account"
          title="Start your study abroad journey with a clear plan."
          description="One account for your documents, messages and application progress with VN Group."
          points={[
            'Fill in your profile and personal details',
            'Confirm your email with the link we send you',
            'Share documents and talk with our team',
          ]}
        />
      )}
    >
      <div className="auth-heading">
        <p className="auth-kicker">Registration</p>
        <h1 className="auth-title">Create your account</h1>
        <p className="auth-intro">
          It takes about five minutes. All fields are required unless marked <span className="auth-optional auth-optional--inline">Optional</span>.
        </p>
      </div>

      <form ref={formRef} onSubmit={openNotice} className="auth-form auth-register-form">
        <Section title="Profile" description="Your photo, account type and sign-in details.">
          <div className="auth-photo">
            <div className="auth-photo-preview">
              {preview
                ? <img src={preview} alt="Selected profile photo preview" />
                : <svg aria-hidden="true" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="24" cy="18" r="7.5" /><path strokeLinecap="round" d="M10 40c1.8-7 7.3-10.5 14-10.5S36.2 33 38 40" /></svg>}
            </div>
            <div className="auth-photo-body">
              <p className="auth-label" id="photo-label">Profile photo</p>
              <p className="auth-hint" id="photo-hint">JPEG, PNG or WebP. Each photo must be 5 MB or smaller.</p>
              <div className="auth-photo-actions">
                <label className="auth-upload-btn">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    required
                    onChange={onPhoto}
                    className="sr-only"
                    aria-labelledby="photo-label photo-button-text"
                    aria-describedby={photoErr ? 'photo-error photo-hint' : 'photo-hint'}
                    aria-invalid={photoErr ? true : undefined}
                  />
                  <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7"><path strokeLinecap="round" strokeLinejoin="round" d="M10 13V4m0 0L6.5 7.5M10 4l3.5 3.5M4 13.5v1A1.5 1.5 0 0 0 5.5 16h9a1.5 1.5 0 0 0 1.5-1.5v-1" /></svg>
                  <span id="photo-button-text">{photo ? 'Change photo' : 'Upload photo'}</span>
                </label>
                {photo && <span className="auth-photo-name" title={photo.name}>{photo.name}</span>}
              </div>
              {photoErr && <p id="photo-error" className="auth-field-error" role="alert">{photoErr}</p>}
            </div>
          </div>

          <div className="auth-grid">
            <AuthField
              label="I am registering as"
              hint={f.role === 'principal'
                ? 'After you verify your email, VN Group staff review and approve this account type. Until then you will only see an "awaiting approval" page.'
                : f.role === 'consultancy_staff'
                  ? 'Only approved VN Group staff email addresses can create a staff account.'
                  : undefined}
              span
            >
              <select className="auth-input auth-select" value={f.role} onChange={changeRole}>
                {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </AuthField>
            <AuthField label="Full name" span>
              <input className="auth-input" required autoComplete="name" placeholder="As shown on your passport or ID" value={f.full_name} onChange={set('full_name')} />
            </AuthField>
            <AuthField label="Email address" hint="Use an inbox you can open — we'll email you a link to confirm it.">
              <input className="auth-input" type="email" required autoComplete="email" placeholder="you@example.com" value={f.email} onChange={set('email')} />
            </AuthField>
            <AuthField label="Password" hint="At least 8 characters.">
              <PasswordInput wrapperClassName="auth-password" className="auth-input" autoComplete="new-password" required minLength={8} value={f.password} onChange={set('password')} />
            </AuthField>
          </div>
        </Section>

        <Section title="Personal information" description="Used to verify your identity and prepare your applications.">
          <div className="auth-grid">
            <AuthField label="Date of birth">
              <input className="auth-input" type="date" required autoComplete="bday" value={f.date_of_birth} onChange={set('date_of_birth')} />
            </AuthField>
            <AuthField label="Gender">
              <select className="auth-input auth-select" required value={f.gender} onChange={set('gender')}>
                <option value="" disabled>Select gender</option>
                {GENDERS.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </AuthField>
            <AuthField label="Citizenship / Nationality">
              <input className="auth-input" required placeholder="e.g. Nepali" value={f.citizenship} onChange={set('citizenship')} />
            </AuthField>
            <AuthField label="Phone number" hint="Use your own active number." error={phoneError}>
              <input className="auth-input" type="tel" inputMode="tel" autoComplete="tel" required={REQUIRE_PHONE} placeholder="e.g. 9812345678 or +9779812345678" value={f.phone} onChange={(e) => { set('phone')(e); setPhoneError('') }} onBlur={(e) => {
                if (REQUIRE_PHONE && !e.target.value.trim()) setPhoneError('Enter your phone number.')
                else if (e.target.value.trim() && !normalizePhone(e.target.value)) setPhoneError('Enter a valid phone number.')
              }} />
            </AuthField>
            <AuthField label="Referred by" hint="Name of the person or agent who told you about VN Group." optional span>
              <input className="auth-input" autoComplete="off" maxLength={150} placeholder="Leave blank if nobody referred you" value={f.referred_by} onChange={set('referred_by')} />
            </AuthField>
          </div>
        </Section>

        {showSignupIdPhotos && <Section title="Identity documents" description="Photos of your citizenship certificate or National ID card. Only VN Group staff can view them.">
          <div className="auth-grid">
            {[['front', 'Front side', idFront], ['back', 'Back side', idBack]].map(([side, label, file]) => (
              <div key={side} className="auth-id-upload">
              <p className="auth-label" id={`id-${side}-label`}>Citizenship / National ID - {label === 'Front side' ? 'front' : 'back'}</p>
                <label className="auth-upload-btn">
                  <input
                    type="file"
                    accept="image/jpeg,image/png"
                    required={showSignupIdPhotos}
                    onChange={onIdPhoto(side)}
                    className="sr-only"
                    aria-labelledby={`id-${side}-label id-${side}-text`}
                    aria-describedby={idErr[side] ? `id-${side}-error` : undefined}
                    aria-invalid={idErr[side] ? true : undefined}
                  />
                  <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7"><path strokeLinecap="round" strokeLinejoin="round" d="M10 13V4m0 0L6.5 7.5M10 4l3.5 3.5M4 13.5v1A1.5 1.5 0 0 0 5.5 16h9a1.5 1.5 0 0 0 1.5-1.5v-1" /></svg>
                  <span id={`id-${side}-text`}>{file ? 'Change photo' : `Upload ${side}`}</span>
                </label>
                {file && <span className="auth-photo-name" title={file.name}>{file.name}</span>}
                {idErr[side] && <p id={`id-${side}-error`} className="auth-field-error" role="alert">{idErr[side]}</p>}
              </div>
            ))}
            <p className="auth-hint auth-field--span">JPEG, PNG or WebP. Each photo must be 5 MB or smaller. Make sure all four corners and the text are clear.</p>
          </div>
        </Section>}

        {bankDetailsVisible && (
          <Section title="Bank details" description="Required for this account type.">
            <div className="auth-grid">
              <AuthField label="Account holder name" hint="Exactly as the bank shows it." error={bankFieldErrors.bank_account_name} span>
                <input className="auth-input" type="text" required autoComplete="off" maxLength={100} placeholder="e.g. Sita Sharma" value={f.bank_account_name} onChange={setBankField('bank_account_name')} />
              </AuthField>
              <AuthField label="Bank name" error={bankFieldErrors.bank_name} span>
                <input className="auth-input" type="text" required autoComplete="off" maxLength={100} placeholder="Full name of your bank" value={f.bank_name} onChange={setBankField('bank_name')} />
              </AuthField>
              <AuthField label="Bank account number" hint="8 to 24 digits." error={bankFieldErrors.bank_account_number} span>
                <input className="auth-input" type="text" inputMode="numeric" required autoComplete="off" placeholder="Digits only" value={f.bank_account_number} onChange={setBankField('bank_account_number')} />
              </AuthField>
              <AuthField label="Nominee name" hint="The nominee registered on this bank account." error={bankFieldErrors.bank_nominee_name} span>
                <input className="auth-input" type="text" required autoComplete="off" maxLength={100} placeholder="e.g. Hari Sharma" value={f.bank_nominee_name} onChange={setBankField('bank_nominee_name')} />
              </AuthField>
              <AuthField label="Nominee phone number" hint="A number we can reach your nominee on, e.g. +9779812345678." error={bankFieldErrors.bank_nominee_phone} span>
                <input className="auth-input" type="tel" inputMode="tel" required autoComplete="off" maxLength={20} placeholder="e.g. 9812345678" value={f.bank_nominee_phone} onChange={setBankField('bank_nominee_phone')} />
              </AuthField>
              <p className="auth-secure-note auth-field--span">
                <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="4" y="8.5" width="12" height="8" rx="1.5"/><path d="M6.5 8.5V6a3.5 3.5 0 0 1 7 0v2.5M10 11.5v2"/></svg>
                Your bank details are stored encrypted and are never shown in full.
              </p>
            </div>
          </Section>
        )}

        {f.role === 'student' && (
          <Section title="Study preferences" description="Optional — helps your counsellor prepare before your first conversation.">
            <div className="auth-grid">
              <AuthField label="Intended course level" optional>
                <select className="auth-input auth-select" value={f.target_course_level} onChange={set('target_course_level')}>
                  <option value="">Not decided yet</option>
                  {COURSE_LEVELS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </AuthField>
              <AuthField label="Field of study" optional>
                <input className="auth-input" placeholder="e.g. Computer Science" value={f.target_field} onChange={set('target_field')} />
              </AuthField>
              <AuthField label="Target country" optional span>
                <input className="auth-input" placeholder="e.g. Australia" value={f.target_country} onChange={set('target_country')} />
              </AuthField>
            </div>
          </Section>
        )}

        <section className="auth-section auth-section--collapsible">
          <h2 className="auth-section-title">
            <button
              type="button"
              className="auth-collapse-toggle"
              aria-expanded={showParent}
              aria-controls="guardian-fields"
              onClick={() => setShowParent((s) => !s)}
            >
              <span className="auth-collapse-text">
                Parent / guardian details
                <span className="auth-optional">Optional</span>
              </span>
              <span className="auth-collapse-action">
                {showParent ? 'Remove' : 'Add details'}
                <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8"><path strokeLinecap="round" strokeLinejoin="round" d="m5.5 8 4.5 4.5L14.5 8" /></svg>
              </span>
            </button>
          </h2>
          <p className="auth-section-description">Add a contact we can reach about your application.</p>
          {/* Fields mount only while open so a hidden, invalid email can't block submit. */}
          <div id="guardian-fields" className="auth-grid auth-reveal" hidden={!showParent}>
            {showParent && <>
              <AuthField label="Name" optional>
                <input className="auth-input" autoComplete="off" value={f.parent_name} onChange={set('parent_name')} />
              </AuthField>
              <AuthField label="Phone" optional>
                <input className="auth-input" type="tel" autoComplete="off" value={f.parent_phone} onChange={set('parent_phone')} />
              </AuthField>
              <AuthField label="Email" optional span>
                <input className="auth-input" type="email" autoComplete="off" value={f.parent_email} onChange={set('parent_email')} />
              </AuthField>
            </>}
          </div>
        </section>

        <div className="auth-finish">
          <label className="auth-consent">
            <input
              type="checkbox"
              className="auth-checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
            />
            <span>
              I agree to VN Group&apos;s{' '}
              <Link to="/terms" target="_blank" rel="noopener" className="auth-text-link auth-text-link--strong">
                Terms and Conditions<span className="sr-only"> (opens in a new tab)</span>
              </Link>{' '}
              and consent to my information being used to process my application.
            </span>
          </label>

          <Err msg={err} />

          <div className="auth-actions">
            <button type="submit" className="auth-submit" disabled={busy} aria-busy={busy} onClick={openNotice}>
              {busy ? <><span className="auth-spinner" aria-hidden="true" />Creating account…</> : 'Create account'}
            </button>
            <p className="auth-switch auth-switch--inline">
              Already registered? <Link to="/login" className="auth-text-link auth-text-link--strong">Log in</Link>
            </p>
          </div>
        </div>
      </form>
      <AccountNoticeDialog open={noticeOpen} onConfirm={() => { continueAfterNotice.current = true; setNoticeOpen(false) }} onCancel={() => setNoticeOpen(false)} />
    </AuthLayout>
  )
}
