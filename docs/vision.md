# Cosmic product vision

This document describes Cosmic’s intended behaviour. The [architecture](architecture.md) describes how the design protects personal data and separates responsibilities.

## Vision

Enable humans to reclaim their time, attention and mental capacity by intelligently automating the complexities of everyday life.

## Mission

Build an open-source, privacy-first, agentic framework that understands the interconnected nature of human life and uses that understanding to anticipate, coordinate and automate personal responsibilities.

## Who it serves

People coordinating work, finances, family, health, home and personal aspirations often have to notice changes in one place and work out the consequences elsewhere. Cosmic should carry that ongoing work through existing conversations. Developers should be able to extend it for different circumstances and regions, starting with India.

## Four foundations

1. **Human Life Ontology.** A shared, extensible vocabulary describes elements of human life and how they relate. Employment, financial obligations and time off are examples.
2. **Personal Life Graph.** Each person has a private, evolving representation of their circumstances. A salary date, repayment schedule and planned holiday can be connected without making the underlying records public or prescribing a storage technology.
3. **Agentic Intelligence.** Cosmic remembers delegated responsibilities, monitors relevant changes, anticipates conflicts and follows through over time. It explains what changed and where a human decision is needed.
4. **Delegated Authority.** People control what Cosmic may access, infer, share and do. Permission to observe does not imply permission to act.

For example, someone delegates “Watch my upcoming EMIs.” A change in payday should prompt a fresh check against repayment dates. Cosmic can flag a projected shortfall in an authorised private chat. Moving money or contacting the lender would require separate authority.

## Security, privacy and sovereignty

Prefer local processing and storage. Give people control over their data, infrastructure and intelligence providers. Minimise collection and retention. Default to minimal permissions, isolate integrations, make access revocable and let people inspect what was accessed, decided and executed.

Evaluate each integration against the narrowest access needed for its purpose. If extracting a single school notice requires full mailbox access, prefer a user-selected notice or a more narrowly scoped integration. Convenience alone cannot justify broader access.

## Boundaries

Cosmic should preserve human judgement and personal relationships. It should work through existing chat surfaces, support replaceable models and remain useful without a mandatory hosted account. Its long-term aim is an open, modular foundation for personal automation across regions.
