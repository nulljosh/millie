# Secretary Roadmap

Each line ships on its own, tested and deployed.

## Done


## Next: more of the Mac by phone

- [ ] **Samantha's own tools.** Notes, reminders and finding files, through Turing, with the same code.
- [ ] **Typing and clicking.** Needs the app signed with the Developer ID first, or macOS forgets its Accessibility permission on every build.
- [ ] **Talk from the Mac.** A call button in the app that uses the microphone instead of a phone (Twilio Voice over WebRTC).

## Next

- [ ] **Fun ideas.** Local events lookup so "what should we do tonight" gets real suggestions.


## Next: gaps against ElevenLabs (checked 2026-12-15)

Reception.ai, their ready-made receptionist, is US$29 a month for 75 minutes, doesn't hold text conversations, and has no outbound errands that we found. The one to use is ElevenAgents (US$6 a month for 75 minutes, then US$0.08 a minute, plus the AI and the phone line). In this order:

- [ ] **Interruptible inbound calls.** Put an ElevenLabs agent on inbound calls so Millie answers faster and can be cut off.
  - Twilio keeps calling the Worker, which screens the caller and then hands over with their register-call. A native number import would take the texts too and skip blocks, daily caps and the spoof check.
  - Register-call has no transfer of its own, so prototype ringing Joshua through a tool that redirects the live Twilio call first.
  - Post-call webhook: summary text, transcript link, caller memory and the live feed, as `/voice/status` does today.
  - Before cutting over: keep recordings off, set retention to 7 days, and update the greeting and both privacy pages, which say ElevenLabs never gets a caller's words.
- [ ] **Practice conversations.** Simulated callers that run before a deploy, including a difficult store.
- [ ] **Languages.** Switch by itself to whatever the caller speaks, once inbound is on ElevenLabs.

Outbound errands stay on Twilio: handing a call to Joshua for a PIN and taking it back isn't documented there.

## Ingested 2026-11-13
