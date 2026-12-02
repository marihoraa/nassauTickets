# Diagramas UML — nassauTickets

## 1. Diagrama de Casos de Uso

```mermaid
flowchart LR
    AC["Agente Cliente (AC)
(Anônimo / LGPD)"]
    AA["Agente Atendente (AA)
(Autenticado)"]
    GE["Gestor Único
(AA + Perfil Gestor)"]

    UC1(["UC-01: Emitir Senha (SP/SE/SG)"])
    UC2(["UC-02: Acompanhar Painel TV e Áudio"])
    UC3(["UC-03: Autenticar no Sistema"])
    UC4(["UC-04: Chamar Próxima Senha"])
    UC5(["UC-05: Chamar Novamente (Última chamada)"])
    UC6(["UC-06: Iniciar / Finalizar / Ausência"])
    UC7(["UC-07: Relatórios Diário, Mensal, TM e Auditoria"])
    UC8(["UC-08: Cadastrar AA, Guichês e Backup"])
    UC9(["UC-09: Simular Queda e Reconciliar Banco"])

    AC --> UC1
    AC --> UC2
    AA --> UC3
    AA --> UC4
    AA --> UC5
    AA --> UC6
    GE -.->|herda| AA
    GE --> UC7
    GE --> UC8
    GE --> UC9
```

## 2. Diagrama de Máquina de Estados da Senha

```mermaid
stateDiagram-v2
    [*] --> EMITIDA: Totem (AC)
    EMITIDA --> AGUARDANDO: Registro na fila
    AGUARDANDO --> [*]: Fim do expediente 17h (Descartada)
    AGUARDANDO --> CHAMADA: 1ª chamada (AA)
    CHAMADA --> EM_ATENDIMENTO: Cliente comparece
    CHAMADA --> CHAMADA_NOVAMENTE: Chamar Novamente (Última chamada)
    CHAMADA_NOVAMENTE --> EM_ATENDIMENTO: Cliente comparece
    CHAMADA_NOVAMENTE --> NÃO_COMPARECEU: Ausente após 2 chamadas
    EM_ATENDIMENTO --> ATENDIDA: Finalizar atendimento (AA)
    ATENDIDA --> [*]
    NÃO_COMPARECEU --> [*]
```

## 3. Diagrama de Sequência — Chamada Concorrente + Fluxo Completo

```mermaid
sequenceDiagram
    actor AC as Cliente (Totem)
    participant API as Backend Python (Flask v1)
    participant DB as MySQL 8.0 (SKIP LOCKED)
    actor AA1 as Atendente Guichê 01
    actor AA2 as Atendente Guichê 02
    participant TV as Painel TV (React Native)

    AC->>API: POST /api/v1/tickets { type: "SP" }
    API->>DB: INSERT Ticket (YYMMDD-SP001, AGUARDANDO)
    API-->>AC: 201 Created (comprovante anônimo)

    par Chamada simultânea em 2 guichês
        AA1->>API: POST /api/v1/tickets/call-next (desk=1, Idempotency-Key)
        AA2->>API: POST /api/v1/tickets/call-next (desk=2, Idempotency-Key)
    end

    API->>DB: BEGIN + SELECT ... FOR UPDATE SKIP LOCKED (Ciclo SP -> SE|SG)
    DB-->>API: Guichê 01 recebe SP001 | Guichê 02 recebe próxima (SE/SG) sem duplicidade
    API-->>AA1: 200 OK { ticket: SP001, audioAnnouncement }
    API-->>AA2: 200 OK { ticket: SE001, audioAnnouncement }

    TV->>API: GET /api/v1/tickets/panel
    API-->>TV: Últimas 5 chamadas + audioAnnouncement
    TV->>TV: Anuncia por voz (expo-speech)

    AA1->>API: POST /api/v1/tickets/{id}/start
    AA1->>API: POST /api/v1/tickets/{id}/finish
    API->>DB: UPDATE status=ATENDIDA, duration_seconds, auditoria
```
