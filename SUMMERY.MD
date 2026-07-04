# FinTraceAI - Master Project Context Document

Version: 1.0
Status: Master Project Specification
Project Type: Government Cybersecurity Hackathon
Project Category: AI + FinTech + Financial Investigation + Cyber Forensics
Development Methodology: Enterprise Software Development Lifecycle (SDLC)

================================================================================
1. ORIGINAL HACKATHON PROBLEM STATEMENT
================================================================================

Problem Statement

Automated Financial Data Analysis System

Investigations often involve analyzing bank statements from multiple sources and formats, which can be time-consuming and require significant manpower.

Currently, tracking suspicious transactions, tracing fund flows, and identifying relationships between accounts becomes challenging due to the large volumes of data.

Objective:

Develop a tool or solution that:

• Ingests bank statements received in different formats.
• Standardizes all transaction data.
• Detects suspicious financial activities.
• Traces movement of money across accounts.
• Uncovers hidden relationships between accounts and entities.

================================================================================
2. PROJECT NAME
================================================================================

FinTraceAI

Tagline

"Turning Financial Evidence into Actionable Intelligence"

================================================================================
3. PROJECT VISION
================================================================================

FinTraceAI is NOT a banking application.

It is NOT an accounting software.

It is NOT an Anti-Money Laundering (AML) platform.

It is an AI Assisted Financial Investigation Platform built specifically for investigators.

The platform helps investigators transform thousands of scattered financial records into one unified investigation workspace.

================================================================================
4. PROJECT GOAL
================================================================================

Build an investigator-first platform capable of:

• Uploading bank statements
• Understanding multiple bank formats
• Standardizing transaction data
• Detecting suspicious financial activities
• Reconstructing fund flow
• Discovering hidden relationships
• Visualizing financial networks
• Generating professional investigation reports

The complete investigation process should take minutes instead of days.

================================================================================
5. TARGET USERS
================================================================================

Primary Users

• Cyber Crime Investigation Teams
• Government Investigation Agencies
• Financial Intelligence Units
• Economic Offences Wing (EOW)
• Internal Bank Investigation Teams
• Financial Forensic Experts
• Compliance Officers

Secondary Users

• Auditors
• NBFCs
• Banks
• Chartered Accountants

================================================================================
6. BUSINESS PROBLEM
================================================================================

Today investigators receive:

PDF

↓

Scanned PDF

↓

Images

↓

Excel

↓

CSV

↓

Different Bank Formats

↓

Different Date Formats

↓

Different Transaction Formats

↓

Different Narration Styles

↓

Manual Investigation

↓

Days or Weeks of Work

Problems:

• Huge manual effort
• Human errors
• Difficult relationship tracing
• Difficult fund tracking
• Poor visualization
• No centralized investigation system

================================================================================
7. OUR SOLUTION
================================================================================

FinTraceAI automates the complete investigation pipeline.

Upload Files

↓

Extract Data

↓

Normalize Transactions

↓

Analyze Transactions

↓

Detect Suspicious Activities

↓

Build Relationship Graph

↓

Generate AI Summary

↓

Generate Investigation Report

================================================================================
8. WHAT WE ARE BUILDING
================================================================================

We are building a complete Financial Investigation Platform.

Modules

1. Authentication
2. Upload System
3. OCR Engine
4. Statement Parser
5. Transaction Normalization
6. Investigation Engine
7. Rule Engine
8. Risk Engine
9. Entity Resolution
10. Graph Engine
11. Timeline Engine
12. AI Intelligence Layer
13. Report Generator
14. Dashboard

================================================================================
9. WHAT WE ARE NOT BUILDING
================================================================================

We are NOT building

• Banking Core
• Internet Banking
• Payment Gateway
• Transaction Processing System
• Banking Database
• Real Customer Banking Portal
• Money Transfer Application

================================================================================
10. CORE PHILOSOPHY
================================================================================

Every feature must satisfy:

1.
Help investigators.

2.
Be explainable.

3.
Be reproducible.

4.
Never generate fake information.

5.
Never invent transactions.

6.
Never hallucinate investigation results.

7.
Every alert must be backed by evidence.

================================================================================
11. MOST IMPORTANT DEVELOPMENT RULE
================================================================================

NO FAKE DATA.

NO FAKE OUTPUT.

NO HARDCODED RESULTS.

NO RANDOM AI RESPONSES.

NO GENERATED TRANSACTIONS.

NO ASSUMPTIONS.

NO HALLUCINATIONS.

Every output must be generated from actual uploaded data.

If information is unavailable,

the system MUST explicitly state

"Information unavailable"

instead of guessing.

This rule is ABSOLUTELY MANDATORY.

================================================================================
12. INVESTIGATION PIPELINE
================================================================================

Upload

↓

Validation

↓

OCR

↓

Parsing

↓

Normalization

↓

Rule Engine

↓

Risk Scoring

↓

Entity Resolution

↓

Graph Analysis

↓

Timeline Generation

↓

AI Summary

↓

Report Generation

================================================================================
13. KEY PROJECT MODULES
================================================================================

Authentication Module

↓

Upload Module

↓

OCR Module

↓

Parser Module

↓

Normalization Module

↓

Investigation Module

↓

Rule Engine

↓

Risk Engine

↓

Entity Resolution

↓

Graph Intelligence

↓

Timeline

↓

AI Layer

↓

Report Generator

↓

Dashboard

================================================================================
14. MAJOR LOOPHOLES IDENTIFIED DURING RESEARCH
================================================================================

Existing enterprise solutions are:

• Extremely expensive
• Complex
• Enterprise only
• Difficult to customize
• Poor visualization
• Poor investigator workflow
• Heavy infrastructure
• Weak relationship discovery
• Weak graph analytics
• Limited explainability

Our solution addresses these gaps by providing:

• Lightweight deployment
• AI assisted investigation
• Explainable outputs
• Interactive graph visualization
• Investigator focused workflow

================================================================================
15. PROJECT USP
================================================================================

Universal Statement Parser

+

Investigation Engine

+

Graph Intelligence

+

Explainable AI

+

Professional Reports

+

Investigator Dashboard

================================================================================
16. TECH STACK
================================================================================

Frontend

React
TypeScript
TailwindCSS

Backend

Python
FastAPI

Database

PostgreSQL

Graph Database

Neo4j

Cache

Redis

AI

Ollama

OpenAI (optional)

Sentence Transformers

OCR

PyMuPDF

pdfplumber

PaddleOCR

Tesseract

Infrastructure

Docker

Docker Compose

GitHub Actions

================================================================================
17. SOFTWARE DEVELOPMENT PROCESS
================================================================================

Phase 1

Planning

↓

Architecture

↓

Documentation

↓

Project Setup

--------------------------------

Phase 2

Authentication

↓

Database

↓

Backend

--------------------------------

Phase 3

OCR

↓

Parsing

↓

Normalization

--------------------------------

Phase 4

Investigation Engine

↓

Rule Engine

↓

Risk Engine

--------------------------------

Phase 5

Entity Resolution

↓

Graph Intelligence

↓

Timeline

--------------------------------

Phase 6

AI Layer

↓

Reports

↓

Frontend

--------------------------------

Phase 7

Testing

↓

Security

↓

Deployment

↓

Demo

================================================================================
18. AUTHENTICATION REQUIREMENTS
================================================================================

THIS IS A GOVERNMENT CYBERSECURITY HACKATHON.

Security is a primary requirement.

Authentication MUST NOT be fake.

Required authentication:

• Google OAuth 2.0 Login (for the demo account)
• Secure session persistence
• JWT access tokens
• Refresh tokens
• Secure password hashing if local accounts are later added
• HTTPS-only cookies (production)
• Role-Based Access Control (RBAC)
• Audit logging of authentication events

For the hackathon demo:
- Sign in with your own Google account using real OAuth.
- Store the authenticated user in PostgreSQL.
- On subsequent visits, recognize the existing user and log them in without creating a duplicate account.
- Never create a new user record if the same Google account already exists.

Recommended flow:

Google OAuth
↓
Verify Google ID Token
↓
Find existing user by Google Subject ID
↓
If exists → login
Else → create user
↓
Issue JWT + Refresh Token
↓
Store session metadata
↓
Audit log

The authentication system must use official Google OAuth APIs only. Do not fake authentication or simulate login.

================================================================================
19. SHOULD THIS BE PUBLIC?
================================================================================

The application architecture should support public internet deployment, but access to investigative functionality must be restricted.

For the hackathon:

- Allow authentication only through approved Google accounts (whitelist if desired).
- Require login before accessing any investigation features.
- Do not expose uploaded documents or investigation data publicly.

Future production deployments should support organization-managed accounts, SSO, and RBAC.

================================================================================
20. SECURITY REQUIREMENTS
================================================================================

Mandatory

JWT

OAuth

RBAC

HTTPS

Password Hashing

Audit Logs

Rate Limiting

Input Validation

SQL Injection Protection

XSS Protection

CORS

Secure Headers

Secrets Management

Encrypted Storage

Future

MFA

SSO

Hardware Keys

Zero Trust

================================================================================
21. DATA POLICY
================================================================================

Every investigation must be based ONLY on uploaded evidence.

The system shall never fabricate:

Accounts

Transactions

Risk Scores

Graphs

Relationships

Summaries

Reports

If data cannot be derived,

the system must clearly indicate that additional evidence is required.

================================================================================
22. AI POLICY
================================================================================

AI is an assistant.

AI is NOT an investigator.

AI cannot invent findings.

AI explains evidence.

AI summarizes results.

AI assists the investigator.

Final decisions always belong to humans.

================================================================================
23. CODING STANDARDS
================================================================================

Clean Architecture

SOLID

DRY

PEP8

Type Hints

Dependency Injection

Repository Pattern

Service Layer

High Test Coverage

Documentation First

================================================================================
24. PROJECT SUCCESS CRITERIA
================================================================================

The project is successful if an investigator can:

1.
Upload multiple bank statements.

2.
Automatically parse them.

3.
Normalize transactions.

4.
Detect suspicious patterns.

5.
Trace money movement.

6.
Discover hidden relationships.

7.
View an interactive graph.

8.
Receive explainable AI insights.

9.
Generate a professional report.

All using real uploaded evidence.

================================================================================
25. FINAL INSTRUCTIONS FOR EVERY AI AGENT

Before writing code:

Understand the architecture.

Follow Clean Architecture.

Follow the documented project structure.

Never bypass security.

Never use fake implementations.

Never generate fake investigation data.

Every module must be production-quality.

Every function must be documented.

Every API must be validated.

Every database operation must use proper transactions.

Every error must be handled gracefully.

Every component must be independently testable.

Think like a senior software architect, backend engineer, cybersecurity engineer, and government-grade systems developer.

The objective is not only to win a hackathon but to build a realistic foundation for a deployable Financial Investigation Platform that can evolve into an enterprise-grade solution.