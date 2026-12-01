# ADR 001 — Arquitetura em Camadas, Concorrência e Recuperação de Desastres

**Status:** Aceito  
**Data:** 2026-11-26  
**Projeto:** nassauTickets (UNINASSAU — Back End Frameworks & Front End 2026.2)

## 1. Contexto
O sistema controla o atendimento de um Laboratório de Análises Clínicas com múltiplos guichês operando simultaneamente, regras estritas de alternância (`[SP] -> [SE|SG]`), máquina de estados com 7 estados, auditoria completa, LGPD e resiliência contra queda do servidor ou banco de dados.

## 2. Decisões Arquiteturais
1. **Stack Backend:** Python 3.12+/3.14 + **Flask 3.1** + **SQLAlchemy 2.0** sobre **MySQL 8.0** (com fallback SQLite para testes e demonstrações rápidas).
2. **Arquitetura em Camadas:**
   * `routes/`: Camada HTTP (controllers finos, versionamento `/api/v1/...`, OpenAPI/Swagger).
   * `services/`: Regras de negócio (`rules.py`), máquina de estados (`state_machine.py`), simulação estatística (`simulation_service.py`), validação (`validation.py`), autenticação/RBAC (`auth_service.py`) e observabilidade (`observability.py`).
   * `models.py` e `database/schema.sql`: Camada de persistência normalizada com chaves estrangeiras, índices compostos e constraints.
3. **Estratégia de Concorrência (Chamadas Simultâneas):**
   * **Nível de Banco (MySQL 8.0):** transação com bloqueio pessimista `SELECT ... FOR UPDATE SKIP LOCKED`, impedindo que dois guichês leiam/aloguem a mesma senha em paralelo.
   * **Nível de Aplicação:** `threading.Lock` garantindo exclusão mútua também em ambientes SQLite/multi-thread.
   * **Nível HTTP:** suporte ao cabeçalho `Idempotency-Key` persistido em `idempotency_records`, neutralizando retentativas duplicadas de rede.
4. **Recuperação de Desastres (Disaster Recovery):**
   * Health check (`GET /api/v1/health`) monitorado continuamente pelo front end.
   * Fallback automático para cache local (`AsyncStorage`) com espelho da fila real e `outageJournal`.
   * Reconciliação idempotente pós-queda (`POST /api/v1/tickets/reconcile-outage`), retirando definitivamente da fila `AGUARDANDO` todas as senhas chamadas na inatividade e gravando auditoria em `outage_reconciliations`.
   * Backup automatizado (`scripts/backup.py` e `POST /api/v1/admin/backup`).
