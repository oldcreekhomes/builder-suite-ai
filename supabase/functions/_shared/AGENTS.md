# Shared email delivery

- App emails use `_shared/resend.ts` through the linked email connection; preserve existing SDK payload options and templates so connection credentials never get sent to the provider directly.
