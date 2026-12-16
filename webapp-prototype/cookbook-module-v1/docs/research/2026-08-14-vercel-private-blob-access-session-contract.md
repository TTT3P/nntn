# Vercel Private Blob and Access Contract Check — 2026-08-14

## Scope

Read-only verification of the current official Vercel contract needed before Cookbook Phase-1 Task 6. No dependency, repository, account, resource, credential or deployment was created.

## Verified provider facts

### Private Blob exact bytes and compare-and-swap

- `@vercel/blob` supports private reads with `get(urlOrPathname, { access: "private" })`. The result includes a `ReadableStream<Uint8Array>` and an ETag, so the adapter can hash exact returned bytes rather than trusting provider metadata.
- Conditional replacement is supported with `put(pathname, body, { access: "private", allowOverwrite: true, ifMatch: etag })`. An ETag mismatch produces `BlobPreconditionFailedError` and must map to the Cookbook stale-write result.
- A correctness-sensitive read after overwrite must use `useCache: false`; Vercel documents that a default private read can return a cached previous object for up to 60 seconds.
- The documented direct SDK credential is `BLOB_READ_WRITE_TOKEN`, not a read-only token. A kitchen project must not receive this credential merely because its HTTP routes expose only GET.

Official sources:

- <https://vercel.com/docs/vercel-blob>
- <https://vercel.com/docs/vercel-blob/using-blob-sdk>
- <https://vercel.com/docs/vercel-blob/private-storage>
- <https://vercel.com/changelog/vercel-blob-now-supports-consistent-reads-on-private-storage>

### Production-hostname protection

- Hobby Standard Protection does not protect a production custom domain.
- Protecting all deployments, including production custom domains, requires Enterprise or Pro with Advanced Deployment Protection. The documentation observed on 2026-08-14 lists the Pro add-on at USD 150/month.
- Vercel Authentication controls access for Vercel users who already have deployment access. It is not a shared kitchen-device session contract.

Official sources:

- <https://vercel.com/docs/deployment-protection>
- <https://vercel.com/docs/deployment-protection/methods-to-protect-deployments>
- <https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication>

### Fixed owner and kitchen surfaces

- Vercel supports multiple Projects connected to one repository. Project environment variables, custom domains and deployment-protection settings are isolated per Project.
- A Blob store may connect to multiple Projects, but the Blob credential itself is read/write. Two Projects alone do not create cryptographic read-only Blob access for the kitchen surface.
- Two fixed deployments remain compatible with the no-role-model decision only when the kitchen deployment never receives write authority and its server boundary exposes a separately constrained capability.

Official sources:

- <https://vercel.com/docs/projects>
- <https://vercel.com/docs/environment-variables>
- <https://vercel.com/docs/vercel-blob>

## D13 finding

Vercel signed private-Blob URLs can constrain a capability to one pathname and `operation: "get"`, with an expiry of up to seven days. The URL cannot be used as PUT authority. This is a time-bounded read capability, not a renewable shared notebook session.

Vercel documents cookie persistence for Password Protection and Vercel Authentication, but not a configurable shared-session lifetime plus unattended renewal. A renewal contract therefore requires either a privileged issuer path or an explicit manual operator action; provider defaults cannot close D13.

Official sources:

- <https://vercel.com/changelog/signed-urls-are-now-available-for-vercel-blob>
- <https://vercel.com/changelog/vercel-private-blob-is-now-generally-available>
- <https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/password-protection>
- <https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication>

## Viable decision shapes

1. **Public derived read snapshot:** simplest operation and no session renewal, but anyone with the URL can read the recipes. This conflicts with the accepted non-anonymous baseline unless TINE explicitly changes the ADR.
2. **Private Blob plus exact-path signed GET capability:** preserves two fixed surfaces and avoids per-user roles. The maximum capability lifetime is seven days; renewal needs a narrowly protected issuer or a scheduled/manual reissue contract.
3. **Protected application session:** strongest conventional revocation and audit path, but introduces an application authorization/capability boundary and production-domain protection cost.

Recommended direction for review, not an accepted decision: option 2, with the kitchen deployment holding no Blob read/write token and receiving only exact-path signed GET authority. TINE still must choose the session lifetime, renewal owner/mechanism and revocation behavior before access implementation begins.

## Remaining blockers

- D13 numeric lifetime and renewal path.
- Whether seven-day maximum signed capabilities are operationally acceptable.
- Whether renewal may require TINE, a scheduled issuer or an independent store operator.
- Final Vercel plan/protection cost acceptance.
- Separate authorization for dependency installation, local provider implementation, cloud resources, credentials, staging and deployment.
