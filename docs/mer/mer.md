# Modelo Entidade-Relacionamento (MER) — nassauTickets

```mermaid
erDiagram
    USERS {
        varchar id PK
        varchar name
        varchar email UK
        varchar password_hash
        enum role "ATENDENTE | GESTOR"
        boolean active
        datetime created_at
    }

    DESKS {
        int number PK
        varchar label
        boolean active
    }

    TICKETS {
        varchar id PK
        varchar code UK "YYMMDD-PPSQ"
        enum type "SP | SE | SG"
        int sequence
        char date_key "YYMMDD"
        enum status "7 estados"
        datetime issued_at
        datetime first_called_at
        datetime second_called_at
        datetime started_at
        datetime finished_at
        int duration_seconds
        int desk_number FK
        varchar attendant_id FK
        varchar attendant_name
        boolean discarded
        datetime discarded_at
        boolean reconciled_from_outage
        json state_history
    }

    CALL_EVENTS {
        varchar event_id PK
        varchar ticket_id FK
        varchar code
        enum type
        int sequence
        int desk_number
        varchar attendant_name
        datetime called_at
        boolean is_last_call
    }

    SYSTEM_SETTINGS {
        varchar key PK
        varchar value
        datetime updated_at
    }

    IDEMPOTENCY_RECORDS {
        varchar idempotency_key PK
        text response_json
        datetime created_at
    }

    OUTAGE_RECONCILIATIONS {
        varchar id PK
        varchar batch_id UK
        datetime reconciled_at
        datetime outage_started_at
        int emitted_synced_count
        int removed_from_queue_count
        json removed_ticket_codes
        varchar actor_name
    }

    ACCESS_LOGS {
        varchar id PK
        datetime timestamp
        varchar request_id
        varchar user_id
        varchar user_role
        varchar method
        varchar path
        int status_code
        varchar client_ip
        int latency_ms
    }

    USERS ||--o{ TICKETS : "atende"
    DESKS ||--o{ TICKETS : "recebe"
    TICKETS ||--o{ CALL_EVENTS : "gera_chamada"
```
