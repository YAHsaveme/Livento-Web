import { api } from "../../api";

export function GoogleButton() {
  return (
    <button
      className="google-auth-button"
      type="button"
      onClick={() => window.location.assign(api.getGoogleLoginURL())}
    >
      <span aria-hidden="true">G</span> Tiếp tục với Google
    </button>
  );
}
