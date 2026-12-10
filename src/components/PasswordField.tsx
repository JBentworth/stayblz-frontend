import { useEffect, useId, useRef, useState, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label: string;
};

/**
 * A password box with our own Show / Hide button.
 * - Shown passwords are plain text boxes, so phone keyboards would capitalise and "correct" them ("secret" →
 *   "Secret") and spell-checkers would read them: all of that is switched off here.
 * - The browser's own reveal eye (Microsoft Edge) is hidden in CSS (`.ld-password input::-ms-reveal`), so there
 *   is one button, and it always tells the truth.
 * - Sending the form hides the password again, so it isn't left on screen and password managers see a
 *   password box to save.
 */
export default function PasswordField({ label, id, ...input }: Props) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const hide = () => setVisible(false);
    form.addEventListener("submit", hide);
    return () => form.removeEventListener("submit", hide);
  }, []);
  return (
    <div className="ld-field">
      <label htmlFor={inputId}>{label}</label>
      <span className="ld-password ld-password-text-toggle">
        <input
          {...input}
          ref={ref}
          id={inputId}
          type={visible ? "text" : "password"}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          data-gramm="false"
        />
        <button
          type="button"
          aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
          aria-pressed={visible}
          aria-controls={inputId}
          // Keep the cursor in the box on phones: tapping the button mustn't close the keyboard.
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => setVisible((value) => !value)}
        >
          {visible ? "Hide" : "Show"}
        </button>
      </span>
    </div>
  );
}
