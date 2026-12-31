import { useEffect } from "react";
import { useContactMessage } from "../../contact/useContactMessage";

/** A letter to Anas, or a message on the machine of Muzvn00. */
export default function Letter({
  phone,
  onSent,
}: {
  phone: boolean;
  onSent: () => void;
}) {
  const { fields, change, state, action, pending } = useContactMessage();
  const { receipt } = state;
  useEffect(() => {
    if (receipt) onSent();
  }, [receipt, onSent]);
  if (state.ok)
    return (
      <div className="worlds-sent" role="status">
        <h2>{phone ? "Message recorded" : "Your letter is on its way"}</h2>
        <p>
          {phone
            ? "You can hang up now. Muzvn00 will get back to you."
            : "It went up through the roof. Anas will get back to you."}
        </p>
      </div>
    );
  return (
    <form action={action}>
      <h2>{phone ? "Leave a message" : "Dear Anas,"}</h2>
      <label className="worlds-message">
        <span>{phone ? "After the tone" : "Your letter"}</span>
        <textarea
          name="message"
          required
          minLength={10}
          maxLength={5000}
          rows={5}
          value={fields.message}
          onChange={change}
        />
      </label>
      <div className="worlds-pair">
        <label>
          <span>First name</span>
          <input
            name="first_name"
            autoComplete="given-name"
            required
            maxLength={100}
            value={fields.first_name}
            onChange={change}
          />
        </label>
        <label>
          <span>Last name</span>
          <input
            name="last_name"
            autoComplete="family-name"
            required
            maxLength={100}
            value={fields.last_name}
            onChange={change}
          />
        </label>
      </div>
      <label>
        <span>Email, for the reply</span>
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          value={fields.email}
          onChange={change}
        />
      </label>
      {/* Only robots fill this in. */}
      <input
        className="sr-only"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
      />
      {state.message && <p role="alert">{state.message}</p>}
      <button type="submit" disabled={pending}>
        {pending ? "Sending" : phone ? "Send message" : "Seal and send"}
      </button>
    </form>
  );
}
