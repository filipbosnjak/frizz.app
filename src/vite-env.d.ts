/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GOOGLE_CLIENT_ID: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

// Google Identity Services (loaded via <script> in index.html)
interface Window {
  google?: typeof google
}
declare namespace google {
  namespace accounts {
    namespace id {
      interface CredentialResponse {
        credential: string
        select_by?: string
      }
      interface IdConfiguration {
        client_id: string
        callback: (response: CredentialResponse) => void
        auto_select?: boolean
        cancel_on_tap_outside?: boolean
        use_fedcm_for_prompt?: boolean
        context?: 'signin' | 'signup' | 'use'
      }
      interface GsiButtonConfiguration {
        type?: 'standard' | 'icon'
        theme?: 'outline' | 'filled_blue' | 'filled_black'
        size?: 'large' | 'medium' | 'small'
        text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin'
        shape?: 'rectangular' | 'pill' | 'circle' | 'square'
        logo_alignment?: 'left' | 'center'
        width?: number
        locale?: string
      }
      function initialize(config: IdConfiguration): void
      function renderButton(parent: HTMLElement, options: GsiButtonConfiguration): void
      function prompt(): void
      function disableAutoSelect(): void
      function cancel(): void
    }
  }
}
