import AnnaAvatar from "./AnnaAvatar";

/** Contextual help that opens Anna with a grounded how-to question. */
export default function AskAnnaHow({ question }: { question: string }) {
  return (
    <button
      type="button"
      className="btn btn-quiet anna-help"
      onClick={() => {
        window.dispatchEvent(new CustomEvent("stayblz-ask-anna", { detail: question }));
      }}
    >
      <AnnaAvatar size={22} />
      Ask Anna how
    </button>
  );
}
