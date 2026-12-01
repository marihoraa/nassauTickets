-- ============================================================================
-- nassauTickets — Schema Oficial MySQL 8.0
-- Sistema de Controle de Atendimento para Laboratório de Análises Clínicas
-- Edital Back End Frameworks (UNINASSAU 2026.2)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS nassautickets
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE nassautickets;

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('ATENDENTE', 'GESTOR') NOT NULL DEFAULT 'ATENDENTE',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS desks (
  number INT PRIMARY KEY,
  label VARCHAR(60) NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tickets (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(24) NOT NULL UNIQUE,
  type ENUM('SP', 'SE', 'SG') NOT NULL,
  sequence INT NOT NULL,
  date_key CHAR(6) NOT NULL,
  status ENUM(
    'EMITIDA',
    'AGUARDANDO',
    'CHAMADA',
    'CHAMADA_NOVAMENTE',
    'EM_ATENDIMENTO',
    'ATENDIDA',
    'NÃO_COMPARECEU'
  ) NOT NULL DEFAULT 'AGUARDANDO',
  issued_at DATETIME NOT NULL,
  first_called_at DATETIME NULL,
  second_called_at DATETIME NULL,
  started_at DATETIME NULL,
  finished_at DATETIME NULL,
  duration_seconds INT NULL,
  desk_number INT NULL,
  attendant_id VARCHAR(64) NULL,
  attendant_name VARCHAR(120) NULL,
  discarded BOOLEAN NOT NULL DEFAULT FALSE,
  discarded_at DATETIME NULL,
  reconciled_from_outage BOOLEAN NOT NULL DEFAULT FALSE,
  state_history JSON NOT NULL,
  CONSTRAINT fk_ticket_desk FOREIGN KEY (desk_number) REFERENCES desks(number),
  CONSTRAINT fk_ticket_attendant FOREIGN KEY (attendant_id) REFERENCES users(id),
  CONSTRAINT chk_ticket_sequence_pos CHECK (sequence > 0),
  CONSTRAINT chk_ticket_duration_nonneg CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  INDEX idx_ticket_queue (status, discarded, type, issued_at),
  INDEX idx_ticket_day_type (date_key, type),
  INDEX idx_ticket_desk_status (desk_number, status),
  INDEX idx_ticket_issued_at (issued_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS call_events (
  event_id VARCHAR(64) PRIMARY KEY,
  ticket_id VARCHAR(64) NOT NULL,
  code VARCHAR(24) NOT NULL,
  type ENUM('SP', 'SE', 'SG') NOT NULL,
  sequence INT NOT NULL,
  desk_number INT NOT NULL,
  attendant_name VARCHAR(120) NOT NULL,
  called_at DATETIME NOT NULL,
  is_last_call BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT fk_call_ticket FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
  INDEX idx_call_called_at (called_at DESC)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS system_settings (
  `key` VARCHAR(64) PRIMARY KEY,
  `value` VARCHAR(255) NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS idempotency_records (
  idempotency_key VARCHAR(128) PRIMARY KEY,
  response_json TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS outage_reconciliations (
  id VARCHAR(64) PRIMARY KEY,
  batch_id VARCHAR(128) NOT NULL UNIQUE,
  reconciled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  outage_started_at DATETIME NULL,
  emitted_synced_count INT NOT NULL DEFAULT 0,
  removed_from_queue_count INT NOT NULL DEFAULT 0,
  removed_ticket_codes JSON NOT NULL,
  actor_name VARCHAR(120) NULL
) ENGINE=InnoDB;

-- Registro de acesso LGPD (rastreabilidade de consultas administrativas sem dados pessoais de pacientes)
CREATE TABLE IF NOT EXISTS access_logs (
  id VARCHAR(64) PRIMARY KEY,
  timestamp DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  request_id VARCHAR(64) NULL,
  user_id VARCHAR(64) NULL,
  user_role VARCHAR(24) NULL,
  method VARCHAR(10) NOT NULL,
  path VARCHAR(255) NOT NULL,
  status_code INT NOT NULL,
  client_ip VARCHAR(64) NULL,
  latency_ms INT NULL,
  INDEX idx_access_timestamp (timestamp DESC),
  INDEX idx_access_user (user_id)
) ENGINE=InnoDB;
