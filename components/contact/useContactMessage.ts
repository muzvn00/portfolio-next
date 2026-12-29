import { useActionState, useEffect, useState, type ChangeEvent } from "react";
import { submitContact } from "../../app/actions/contact";
import {
  phoneError,
  type ContactData,
  type ContactState,
} from "../../lib/contact/contact-validation";
const emptyFields: ContactData = {
  first_name: "",
  last_name: "",
  email: "",
  phone: "",
  message: "",
  topic: "",
};

const initialState: ContactState & { receipt: number } = {
  ok: false,
  message: "",
  receipt: 0,
};
/** What was written so far. It outlives the form, which a stray click can close. */
let draft = emptyFields;

/** One message to Anas, from the contact page or from inside the worlds. */
export function useContactMessage() {
  const [fields, setFields] = useState(draft);
  useEffect(() => {
    draft = fields;
  }, [fields]);
  function change(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const { name, value } = event.target;
    if (name === "phone") event.target.setCustomValidity(phoneError(value));
    setFields((previous) => ({ ...previous, [name]: value }));
  }

  const pick = (topic: string) =>
    setFields((previous) => ({ ...previous, topic }));

  const [state, action, pending] = useActionState(
    async (previous: typeof initialState, data: FormData) => {
      try {
        const result = await submitContact(previous, data);
        if (result.ok) {
          // Said here too, for a form that was closed while it was sending.
          draft = emptyFields;
          setFields(emptyFields);
        }
        return { ...result, receipt: previous.receipt + Number(result.ok) };
      } catch {
        return {
          ok: false,
          message:
            "The connection was interrupted. Your message is still here. Please try again.",
          receipt: previous.receipt,
        };
      }
    },
    initialState
  );
  return { fields, state, action, pending, change, pick };
}
