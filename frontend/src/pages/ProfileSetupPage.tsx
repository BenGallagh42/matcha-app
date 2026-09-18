/**
 * Completing a profile.
 *
 * Everything the backend requires before it will serve candidates lives on one
 * page rather than in a wizard: a wizard hides how much is left, and its own step
 * state is one more thing to get wrong. A checklist at the top shows exactly what
 * is still missing, mirroring the server's rule.
 *
 * Photos save as they are chosen, on their own endpoint. Everything else saves
 * together when the form is submitted.
 */

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircleIcon, CircleIcon } from '@phosphor-icons/react';
import * as profilesApi from '@/api/profiles.api';
import { ApiError } from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { Field, FormError, PrimaryButton, Select, Textarea } from '@/components/form';
import { validateEmail, validateName } from '@/lib/validation';
import { TagInput } from '@/components/TagInput';
import { LocationPicker, type SelectedLocation } from '@/components/LocationPicker';
import { PhotoManager } from '@/components/PhotoManager';
import { PasswordChange } from '@/components/PasswordChange';
import type { Gender, SexualPreference } from '@/types/ui.types';

const GENDERS: ReadonlyArray<{ value: Gender; label: string }> = [
  { value: 'female', label: 'Woman' },
  { value: 'male', label: 'Man' },
  { value: 'other', label: 'Another gender' },
];

const PREFERENCES: ReadonlyArray<{ value: SexualPreference; label: string }> = [
  { value: 'female', label: 'Women' },
  { value: 'male', label: 'Men' },
  { value: 'bisexual', label: 'Everyone' },
];

const MAX_BIO = 500;

/** 18 today, expressed as the latest date of birth that still qualifies. */
function latestAllowedBirthdate(): string {
  const date = new Date();
  date.setFullYear(date.getFullYear() - 18);
  return date.toISOString().split('T')[0];
}

export default function ProfileSetupPage() {
  const { user, refreshUser, isProfileComplete } = useAuth();
  const navigate = useNavigate();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [preference, setPreference] = useState<SexualPreference | ''>('');
  const [biography, setBiography] = useState('');
  const [birthdate, setBirthdate] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [location, setLocation] = useState<SelectedLocation | null>(null);

  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Seed the form from whatever is already saved, so returning to this page to
  // fix one thing does not mean retyping everything.
  //
  // Keyed on the id and not on `user`: every photo action refreshes the profile,
  // and re-seeding then would throw away edits that have not been saved yet.
  useEffect(() => {
    if (!user) return;
    setFirstName(user.firstName);
    setLastName(user.lastName);
    setEmail(user.email);
    setGender(user.gender ?? '');
    setPreference(user.sexualPreference ?? 'bisexual');
    setBiography(user.biography ?? '');
    setBirthdate(user.birthdate ?? '');
    setTags(user.tags);
    if (user.latitude !== null && user.longitude !== null) {
      setLocation({
        latitude: user.latitude,
        longitude: user.longitude,
        locationName: user.locationName ?? 'Saved location',
        isCustomLocation: user.isCustomLocation,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.userId]);

  const pictures = user?.pictures ?? [];
  const hasAvatar = pictures.some((picture) => picture.isProfilePicture);

  // Mirrors backend isProfileComplete() so the checklist cannot disagree with the
  // gate that actually decides.
  const checklist = [
    { label: 'Your gender', done: Boolean(gender) },
    { label: 'Who you want to meet', done: Boolean(preference) },
    { label: 'A few words about you', done: biography.trim().length > 0 },
    { label: 'Where you are', done: location !== null },
    { label: 'A profile picture', done: hasAvatar },
  ];
  const remaining = checklist.filter((item) => !item.done).length;

  function validate(): Record<string, string> {
    const next: Record<string, string> = {};
    const firstNameError = validateName(firstName, 'First name');
    if (firstNameError) next.firstName = firstNameError;
    const lastNameError = validateName(lastName, 'Last name');
    if (lastNameError) next.lastName = lastNameError;
    const emailError = validateEmail(email);
    if (emailError) next.email = emailError;
    if (!gender) next.gender = 'Choose your gender.';
    if (!preference) next.preference = 'Choose who you want to meet.';
    if (!biography.trim()) next.biography = 'Write a line or two about yourself.';
    if (biography.length > MAX_BIO) next.biography = `Keep it under ${MAX_BIO} characters.`;
    if (birthdate && birthdate > latestAllowedBirthdate()) {
      next.birthdate = 'You must be at least 18 to use Matcha.';
    }
    if (!location) next.location = 'Set your location so we can show you people nearby.';
    return next;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    const found = validate();
    if (Object.keys(found).length > 0) {
      setErrors(found);
      const firstId = ['firstName', 'lastName', 'email', 'gender', 'preference', 'birthdate', 'biography'].find(
        (id) => found[id]
      );
      if (firstId) document.getElementById(firstId)?.focus();
      return;
    }
    setErrors({});

    if (!hasAvatar) {
      setFormError('Add at least one photo and mark it as your profile picture.');
      return;
    }

    setBusy(true);
    try {
      const emailChanged = email.trim().toLowerCase() !== (user?.email ?? '').toLowerCase();

      await profilesApi.updateMyProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        // Only sent when it actually changed: the backend re-verifies on any
        // email it receives, which would lock the user out of an unchanged one.
        ...(emailChanged ? { email: email.trim() } : {}),
        gender: gender as Gender,
        sexualPreference: preference as SexualPreference,
        biography: biography.trim(),
        // Only sent when filled: the backend has no way to clear it, and sending
        // an empty string would fail its date parsing.
        ...(birthdate ? { birthdate } : {}),
        latitude: location!.latitude,
        longitude: location!.longitude,
        locationName: location!.locationName,
        isCustomLocation: location!.isCustomLocation,
        tags,
      });

      await refreshUser();
      navigate('/profile', { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors) {
        setErrors(err.fieldErrors);
      } else {
        setFormError(
          err instanceof Error ? err.message : 'Saving your profile failed for an unknown reason.'
        );
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl py-4">
      <h1 className="font-display text-3xl font-medium text-ink">
        {isProfileComplete ? 'Your profile' : 'Finish your profile'}
      </h1>
      <p className="mt-2 text-sm text-stone">
        {isProfileComplete
          ? 'Change anything here and save.'
          : 'Browsing opens once these five things are filled in.'}
      </p>

      {remaining > 0 && (
        <ul className="mt-6 flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
          {checklist.map((item) => (
            <li key={item.label} className="flex items-center gap-2 text-sm">
              {item.done ? (
                <CheckCircleIcon size={18} weight="fill" className="text-matcha" aria-hidden="true" />
              ) : (
                <CircleIcon size={18} className="text-stone/50" aria-hidden="true" />
              )}
              <span className={item.done ? 'text-stone' : 'text-ink'}>{item.label}</span>
              <span className="sr-only">{item.done ? ' - done' : ' - still needed'}</span>
            </li>
          ))}
        </ul>
      )}

      {/* Photos sit outside the form: they save immediately on their own endpoint,
          and nesting them would let Enter in a text field trigger an upload. */}
      <section className="mt-8">
        <PhotoManager pictures={pictures} onChanged={refreshUser} />
      </section>

      <form onSubmit={handleSubmit} noValidate className="mt-8 flex flex-col gap-6">
        {/* Subject IV.2: "Users must be able to modify this information at any
            time, as well as update their last name, first name, and email
            address." */}
        <div className="grid gap-6 sm:grid-cols-2">
          <Field
            id="firstName"
            label="First name"
            value={firstName}
            onChange={setFirstName}
            onBlur={() => setErrors((c) => ({ ...c, firstName: validateName(firstName, 'First name') ?? undefined }))}
            autoComplete="given-name"
            error={errors.firstName}
          />
          <Field
            id="lastName"
            label="Last name"
            value={lastName}
            onChange={setLastName}
            onBlur={() => setErrors((c) => ({ ...c, lastName: validateName(lastName, 'Last name') ?? undefined }))}
            autoComplete="family-name"
            error={errors.lastName}
          />
        </div>

        <Field
          id="email"
          label="Email"
          type="email"
          value={email}
          onChange={setEmail}
          onBlur={() => setErrors((c) => ({ ...c, email: validateEmail(email) ?? undefined }))}
          autoComplete="email"
          hint={
            email.trim().toLowerCase() !== (user?.email ?? '').toLowerCase()
              ? 'Changing this signs you out until you click the link we send to the new address.'
              : undefined
          }
          error={errors.email}
        />

        <div className="grid gap-6 sm:grid-cols-2">
          <Select
            id="gender"
            label="I am"
            value={gender}
            onChange={setGender}
            options={GENDERS}
            placeholder="Choose…"
            error={errors.gender}
          />
          <Select
            id="preference"
            label="I want to meet"
            value={preference}
            onChange={setPreference}
            options={PREFERENCES}
            placeholder="Choose…"
            hint="You can change this whenever you like."
            error={errors.preference}
          />
        </div>

        <Field
          id="birthdate"
          label="Date of birth"
          type="date"
          value={birthdate}
          onChange={setBirthdate}
          max={latestAllowedBirthdate()}
          hint="Shown as your age, never as the exact date."
          error={errors.birthdate}
        />

        <Textarea
          id="biography"
          label="About you"
          value={biography}
          onChange={setBiography}
          maxLength={MAX_BIO}
          rows={5}
          hint="What you are into, what you are looking for. Two sentences is plenty."
          error={errors.biography}
        />

        <TagInput value={tags} onChange={setTags} error={errors.tags} />

        <LocationPicker value={location} onChange={setLocation} error={errors.location} />

        {formError && <FormError message={formError} />}

        <PrimaryButton type="submit" busy={busy} busyLabel="Saving…">
          {isProfileComplete ? 'Save changes' : 'Save and start browsing'}
        </PrimaryButton>
      </form>

      {/* Outside the form above: it saves to its own endpoint, and pressing Enter
          in one must never submit the other. */}
      <section className="mt-10 border-t border-line pt-8">
        <PasswordChange />
      </section>
    </div>
  );
}
