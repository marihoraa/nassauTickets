# nassauTickets

Sistema de Controle de Atendimento para um Laboratório de Análises Clínicas — Projeto Integrado das disciplinas de **Back End Frameworks** (Prof. Eduardo Hernandes) e **Front End** (Prof. João Ferreira) — UNINASSAU 2026.2.

## Descrição

O **nassauTickets** é um sistema completo de gestão de filas, emissão de senhas, chamada em painel com áudio, operação de guichês, auditoria e relatórios para um Laboratório de Análises Clínicas. A solução implementa a API REST versionada (`/api/v1`) em **Python (Flask + SQLAlchemy)** sobre **MySQL 8.0** (com fallback SQLite para execução imediata), integrada ao front end multiplataforma em **React Native (Expo)**.

---

## Tecnologias e Versões Utilizadas

| Camada | Tecnologia | Versão / Pacotes Principais |
|---|---|---|
| **Back End** | **Python + Flask** | Python 3.12+ / 3.14, Flask 3.1, Flask-SQLAlchemy 3.1, SQLAlchemy 2.0, Flask-CORS 5.0, PyMySQL 1.1, Werkzeug 3.1 |
| **Banco de Dados** | **MySQL 8.0** *(fallback SQLite 3)* | Schema normalizado (`backend/database/schema.sql`), migrations automáticas, seed (`backend/seed.py`) e backup (`backend/scripts/backup.py`) |
| **Documentação API** | **OpenAPI 3.0.3 / Swagger UI + Postman** | `/api/docs`, `/api/v1/openapi.json` e `docs/postman/nassauTickets.postman_collection.json` |
| **Testes & CI** | **pytest / unittest + GitHub Actions** | Suíte unitária, integração e concorrência (`backend/tests/`) + pipeline `.github/workflows/ci.yml` |
| **Front End** | **React Native (Expo)** | React 19, React Native 0.79, Expo SDK 53, `react-native-web`, `expo-speech`, `AsyncStorage` |

### Justificativa Técnica das Escolhas

* **Python + Flask + SQLAlchemy 2.0:** opção prevista na infraestrutura do laboratório, oferecendo arquitetura limpa em camadas (`routes/`, `services/`, `models.py`), hash seguro de senhas (`Werkzeug`), suporte a bloqueio pessimista transacional (`SELECT ... FOR UPDATE SKIP LOCKED`) no MySQL 8.0 e alta produtividade nos testes automatizados.
* **React Native (Expo):** previsto na infraestrutura mobile/web do laboratório, permitindo entregar Totem, Painel TV, Posto de Atendimento e Gestão a partir de uma única base de código rodando em navegador Web (`react-native-web`) e celular (`Expo Go`).

---

## Pré-requisitos e Dependências

* **Python 3.12+** (ou 3.14) e `pip` — dependências declaradas em `backend/requirements.txt`
* **Node.js LTS 22+** e `npm` — dependências declaradas em `frontend/package.json`
* *(Opcional)* **MySQL 8.0** instalado localmente (caso prefira usar MySQL em vez do SQLite padrão)

---

## Instalação e Execução (Passo a Passo)

### Opção A — Comando Único Local (Backend Python + Frontend React Native)

* **Primeira execução** (cria `backend/.venv`, copia os `.env.example`, instala dependências Python/Node e sobe tudo):
  ```bash
  python start.py --setup
  ```
  *(ou `npm run setup`)*

* **Execuções seguintes (Web / Painel TV / Totem):**
  ```bash
  python start.py
  ```
  *(ou `npm run dev`)*

* **Execução Mobile (Expo Go / QR Code):**
  ```bash
  python start.py --mobile
  ```

### Opção B — Execução Manual Separada

#### 1. Back End (Python / Flask)

```bash
cd backend
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# Linux / macOS:      source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python app.py
```

* **SQLite (padrão sem configuração):** deixe `DATABASE_URL=` vazio no `backend/.env`; o banco `backend/nassautickets.db` é criado e populado (`seed.py`) automaticamente.
* **MySQL 8.0 local:** execute `mysql -u root -p < backend/database/schema.sql` e configure `DATABASE_URL=mysql+pymysql://usuario:senha@localhost:3306/nassautickets?charset=utf8mb4` no `backend/.env`.

#### 2. Front End (React Native / Expo)

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

### Variáveis de Ambiente

* **Back End (`backend/.env.example`):** `HOST`, `PORT`, `FLASK_DEBUG`, `SECRET_KEY`, `DATABASE_URL`, `CORS_ORIGINS`, `TOKEN_EXPIRATION_SECONDS`.
* **Front End (`frontend/.env.example`):** `EXPO_PUBLIC_API_URL=http://localhost:5000/api/v1` e `EXPO_PUBLIC_API_TIMEOUT=4500`.

> **Segurança:** arquivos `.env` nunca são versionados (protegidos no `.gitignore`). Em produção, substitua `SECRET_KEY` por uma chave aleatória forte.

---

## Usuários de Teste e Dados Iniciais (Seed)

Ao iniciar pela primeira vez (ou ao chamar `POST /api/v1/settings/reset-demo`), o arquivo `backend/seed.py` popula 4 guichês (`01` a `04`), histórico diário/mensal realista (~5% de abandono e TMs dentro da distribuição), 5 chamadas recentes no painel, 5 senhas aguardando na fila e os seguintes usuários:

| Perfil | Nome | E-mail | Senha | Permissões |
|---|---|---|---|---|
| **Gestor (Único)** | Mariana Costa | `gestor@nassautickets.com` | `gestor123` | Operação de guichê + Relatórios, Auditoria, Cadastros, Simulação e Backup |
| **Atendente (AA)** | Ana Paula Silva | `ana.silva@nassautickets.com` | `atendente123` | Chamada, rechamada, início, encerramento e ausência nos guichês |
| **Atendente (AA)** | Carlos Eduardo Lima | `carlos.lima@nassautickets.com` | `atendente123` | Chamada, rechamada, início, encerramento e ausência nos guichês |

*O Agente Cliente (AC) não utiliza login — interage anonimamente apenas com o Totem (`POST /api/v1/tickets`), em conformidade com a LGPD.*

---

## Como Executar os Testes Automatizados

Com o ambiente virtual do backend ativado dentro de `backend/`:

```bash
cd backend
pytest -v
```

Ou utilizando apenas a biblioteca padrão do Python:

```bash
cd backend
python -m unittest discover -s tests -v
```

### Cobertura da Suíte de Testes (`backend/tests/`)

* `test_rules_and_state_machine.py` — Testes unitários: formato `YYMMDD-PPSQ`, ciclo `[SP] → [SE|SG]`, expediente `07h–17h`, todos os 7 estados + rejeição de transições inválidas, distribuições estatísticas de TM (`SP` 15±5m, `SG` 5±3m, `SE` 1m 95%/5m 5%), taxa de 5% de abandono, payload de áudio e validações de entrada.
* `test_api_integration.py` — Testes de integração HTTP: fluxo completo (emissão → chamada → rechamada → início → finalização → ausência), RBAC (AA vs. Gestor vs. Totem anônimo), painel com no máximo 5 chamadas sem expor próxima senha, encerramento de expediente com descarte da fila, reconciliação pós-queda do banco, Swagger/OpenAPI e headers OWASP.
* `test_concurrency.py` — Teste de concorrência real com 4 threads simultâneas (`threading.Barrier`) chamando `call_next_ticket` no mesmo instante, validando **zero duplicidade** na entrega das senhas + deduplicação via `Idempotency-Key`.

---

## Documentação da API (Swagger / OpenAPI & Postman)

* **Swagger UI interativo:** `http://localhost:5000/api/docs` (ou `/api/v1/docs`)
* **Especificação OpenAPI 3.0.3 (JSON):** `http://localhost:5000/api/v1/openapi.json` (arquivo em `backend/docs/openapi.json`)
* **Coleção Postman pronta para importar:** `docs/postman/nassauTickets.postman_collection.json`

### Resumo das Rotas Principais (`/api/v1`)

| Método | Endpoint | Acesso | Descrição |
|---|---|---|---|
| `GET` | `/api/v1/health` | Público | Health check da API e banco de dados |
| `GET` | `/api/v1/metrics` | Público | Métricas de observabilidade (latência, erros, requisições e fila) |
| `POST` | `/api/v1/auth/login` | Público | Login AA / Gestor (retorna token `Bearer`) |
| `POST` | `/api/v1/tickets` | Anônimo (AC) | Emissão de senha no Totem (`SP`, `SE`, `SG`) |
| `GET` | `/api/v1/tickets/panel` | Público | Últimas 5 chamadas + `audioAnnouncement` (nunca exibe próxima senha) |
| `POST` | `/api/v1/tickets/call-next` | AA / Gestor | Chama próxima senha com controle de concorrência + `Idempotency-Key` |
| `POST` | `/api/v1/tickets/{id}/recall` | AA / Gestor | Chamar Novamente (`CHAMADA_NOVAMENTE` + `"Última chamada"`) |
| `POST` | `/api/v1/tickets/{id}/start` | AA / Gestor | Iniciar atendimento (`EM_ATENDIMENTO`) |
| `POST` | `/api/v1/tickets/{id}/finish` | AA / Gestor | Encerrar atendimento (`ATENDIDA`, com opção `simulateTm`) |
| `POST` | `/api/v1/tickets/{id}/no-show` | AA / Gestor | Registrar ausência (`NÃO_COMPARECEU`) após 2 chamadas |
| `POST` | `/api/v1/tickets/reconcile-outage` | Contingência | Atualiza o banco pós-queda e retira da fila senhas chamadas na inatividade |
| `GET` | `/api/v1/reports/summary` | Gestor | Quantitativos gerais e por tipo (diário e mensal) |
| `GET` | `/api/v1/reports/tm` | Gestor | Relatório de Tempo Médio de Atendimento (TM) e Espera (TME) |
| `GET` | `/api/v1/reports/performance` | Gestor | Indicadores de desempenho (espera, TM, abandono, por guichê e por AA) |
| `GET` | `/api/v1/reports/detailed` | Gestor | Relatório detalhado por senha (campos em branco se não atendida) |
| `GET` | `/api/v1/reports/audit` | Gestor | Auditoria (AA, guichê, senha, 1ª chamada, 2ª chamada, início e fim) |
| `GET` | `/api/v1/reports/access-logs` | Gestor | Registro de acessos administrativos (LGPD) |
| `POST` | `/api/v1/admin/backup` | Gestor | Executa backup do banco (SQLite/MySQL dump + snapshot JSON) |
| `POST` | `/api/v1/simulation/run` | Gestor | Simulação estatística de TM e ~5% de abandono |
| `POST` | `/api/v1/simulation/concurrency-demo` | Gestor | Demonstração ao vivo de chamadas concorrentes sem duplicidade |

---

## Decisões de Arquitetura, Concorrência e Recuperação de Desastres

Documentação completa em `docs/adr/001-arquitetura-e-concorrencia.md`. Resumo:

1. **Separação em camadas:** `routes/` (HTTP e contratos), `services/` (regras da fila, máquina de estados formal, simulação estatística, validação, autenticação/RBAC, observabilidade) e `models.py` + `database/schema.sql` (persistência normalizada com chaves, índices e constraints).
2. **Concorrência sem duplicidade:** combinação em 3 camadas — bloqueio pessimista transacional no MySQL 8.0 (`SELECT ... FOR UPDATE SKIP LOCKED`), lock de exclusão mútua no serviço (`threading.Lock`) para suporte a SQLite/multi-thread e deduplicação HTTP via `Idempotency-Key`.
3. **Recuperação de Desastres (Disaster Recovery):** monitoramento via `/api/v1/health`, tratamento global de falhas SQLAlchemy retornando HTTP `503` padronizado, operação em contingência local no front end com espelho da fila real, reconciliação automática pós-queda (`POST /api/v1/tickets/reconcile-outage`) que retira da fila todas as senhas chamadas na inatividade e estratégia de backup (`backend/scripts/backup.py` + `POST /api/v1/admin/backup`).
4. **Segurança, LGPD e Observabilidade:** senhas com hash (`Werkzeug`), tokens HMAC-SHA256 com expiração, cabeçalhos OWASP (`X-Content-Type-Options`, `X-Frame-Options`, `Cache-Control: no-store`), logs estruturados em JSON com `X-Request-ID`, métricas em `/api/v1/metrics` e registro de acessos administrativos em `access_logs` sem coleta de dados pessoais de pacientes.

---

## Diagramas do Sistema

Os diagramas completos também estão versionados em `docs/mer/mer.md` e `docs/models/uml/diagramas.md`.

### Máquina de Estados da Senha

```mermaid
stateDiagram-v2
    [*] --> EMITIDA: Totem anônimo (AC)
    EMITIDA --> AGUARDANDO: Entra na fila
    AGUARDANDO --> [*]: Encerramento 17h (Descartada)
    AGUARDANDO --> CHAMADA: 1ª chamada (AA)
    CHAMADA --> EM_ATENDIMENTO: Cliente comparece
    CHAMADA --> CHAMADA_NOVAMENTE: Chamar Novamente ("Última chamada")
    CHAMADA_NOVAMENTE --> EM_ATENDIMENTO: Cliente comparece
    CHAMADA_NOVAMENTE --> NÃO_COMPARECEU: Ausente após 2 chamadas
    EM_ATENDIMENTO --> ATENDIDA: Encerrar atendimento (AA)
    ATENDIDA --> [*]
    NÃO_COMPARECEU --> [*]
```

### Modelo Entidade-Relacionamento (MER)

```mermaid
erDiagram
    USERS ||--o{ TICKETS : "atende"
    DESKS ||--o{ TICKETS : "recebe"
    TICKETS ||--o{ CALL_EVENTS : "gera_chamada"
    USERS {
        varchar id PK
        varchar email UK
        varchar password_hash
        enum role
        boolean active
    }
    DESKS {
        int number PK
        varchar label
        boolean active
    }
    TICKETS {
        varchar id PK
        varchar code UK
        enum type
        int sequence
        enum status
        datetime issued_at
        datetime first_called_at
        datetime second_called_at
        datetime started_at
        datetime finished_at
        int duration_seconds
        int desk_number FK
        varchar attendant_id FK
        boolean discarded
        boolean reconciled_from_outage
    }
    CALL_EVENTS {
        varchar event_id PK
        varchar ticket_id FK
        int desk_number
        datetime called_at
        boolean is_last_call
    }
    OUTAGE_RECONCILIATIONS {
        varchar id PK
        varchar batch_id UK
        int removed_from_queue_count
        json removed_ticket_codes
    }
    ACCESS_LOGS {
        varchar id PK
        varchar user_id
        varchar path
        int status_code
        datetime timestamp
    }
```

### Diagrama de Casos de Uso e Sequência

* Consulte `docs/models/uml/diagramas.md` para o **Diagrama de Casos de Uso** completo e o **Diagrama de Sequência** de chamadas concorrentes.

---

## Lista de Funcionalidades Implementadas e Não Implementadas

### Implementadas
* [x] Emissão anônima de senhas (`SP`, `SE`, `SG`) no formato `YYMMDD-PPSQ` com reinício diário.
* [x] Priorização e alternância `[SP] → [SE | SG] → [SP] → [SE | SG]` com tratamento de filas vazias.
* [x] Guichês multifuncionais e expediente das 07h às 17h (bloqueio, conclusão em curso e descarte da fila).
* [x] Máquina de estados formal com os 7 estados, validação rigorosa de transições (HTTP 409 em inválidas) e histórico.
* [x] Controle de concorrência (`SELECT ... FOR UPDATE SKIP LOCKED` + lock + `Idempotency-Key`) com teste automatizado multi-thread e endpoint de demonstração ao vivo.
* [x] Login com hash seguro, token `Bearer`, RBAC (AA e único Gestor), cabeçalhos OWASP e registro de acessos (LGPD).
* [x] Relatórios diários e mensais: quantitativo geral/por tipo, detalhado, TM, desempenho (TME, TM, abandono, por guichê e por atendente) e auditoria completa.
* [x] Simulação estatística de TM (SP 15±5m, SG 5±3m, SE 1m 95%/5m 5%) e taxa de ~5% de abandono.
* [x] Payload estruturado de áudio (`audioAnnouncement`) com indicação de `"Última chamada"`.
* [x] Recuperação de desastres (health check, modo contingência, reconciliação pós-queda retirando da fila senhas chamadas na inatividade e backup).
* [x] API REST versionada (`/api/v1`), Swagger UI (`/api/docs`), OpenAPI 3.0.3, coleção Postman, CI (GitHub Actions) e logs estruturados/métricas.
* [x] Integração completa com o Front End em React Native (Expo).

### Não Implementadas / Melhorias Futuras
* [ ] Atualização em tempo real via WebSockets/SSE (atualmente o Painel TV sincroniza via polling HTTP de 3s).
* [ ] Impressão térmica física via driver ESC/POS dedicado (atualmente suporta impressão do navegador / compartilhamento mobile).
* [ ] Refresh token com revogação em lista distribuída (Redis) para múltiplos nós de API.

---

## Integração com o Front End

1. O front end em `frontend/` (React Native / Expo) consome a API versionada definida em `frontend/.env` (`EXPO_PUBLIC_API_URL=http://localhost:5000/api/v1`).
2. O backend expõe CORS configurável (`CORS_ORIGINS`) e retorna todos os dados necessários ao painel e à síntese de voz (`audioAnnouncement` via `expo-speech`).
3. Para uso no celular via Expo Go na mesma rede Wi-Fi, substitua `localhost` pelo IPv4 da máquina do servidor em `frontend/.env`.

---

## Membros e Divisão de Responsabilidades

| Nome | Matrícula | Papel | Foco na Entrega e Apresentação |
|---|---|---|---|
| Maria Eduarda Cavalcante Hora | 01603709 | Scrum Master | Coordenação do repositório, branches (`dev`/`main`), visão geral da arquitetura e condução do roteiro |
| Tereza Ana Barros e Silva | 01830940 | Documentador | Requisitos, regras de negócio, LGPD, acessibilidade e documentação OpenAPI/Postman |
| Giovanna Cavalcanti Melo | 01828278 | Documentador | Modelagem MER, diagramas UML, ADR e demonstração dos relatórios/auditoria |
| Anna Julia Seixas Silva | 01755954 | Desenvolvedor | Implementação do front end (React Native), integração REST, áudio e fluxo completo (Totem/Painel/Guichê) |
| Diogenes Raimundo Da Silva | 01777145 | Desenvolvedor | Arquitetura do back end (Python/Flask/SQLAlchemy), concorrência, máquina de estados, contingência pós-queda e backup |
| Laura Marques de Arandas | 01850581 | Testador | Suíte de testes automatizados (unitários, integração e concorrência), validação de casos de borda e cenário de falha |

---

## Branches e Versionamento

* **`main`:** código estável e revisado (recomendado marcar a entrega com a tag `v1.0-entrega`).
* **`dev`:** branch de desenvolvimento contínuo com commits semânticos (`feat:`, `fix:`, `docs:`, `test:`, `chore:`), posteriormente integrada à `main` via merge.

---

## Declaração de Uso de Inteligência Artificial Generativa

Em conformidade com o **item 9.5 do Edital do Projeto Final**, declaramos que ferramentas de IA generativa foram utilizadas como apoio na revisão de arquitetura, padronização de documentação (OpenAPI, diagramas Mermaid e README), refatoração de código e ampliação da suíte de testes automatizados. Todo o código-fonte, modelagem de banco de dados, regras de negócio e decisões técnicas foram revisados, testados e compreendidos integralmente pela equipe, que está apta a explicar e defender cada parte do sistema durante a arguição.

---

## Licença

Este projeto está licenciado sob a licença MIT — consulte o arquivo [LICENSE](LICENSE).
