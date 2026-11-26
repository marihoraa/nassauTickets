# Especificação de Requisitos — nassauTickets

**Projeto:** Sistema para Controle de Atendimento de um Laboratório de Análises Clínicas  
**Stack Adotada:** Frontend em **React Native (Expo)** · Backend em **Python (Flask + SQLAlchemy)** · Banco de Dados **MySQL 8.0** *(fallback SQLite em desenvolvimento)*  

---

## 1. Visão Geral e Agentes do Sistema

O **nassauTickets** gerencia o fluxo completo de atendimento (Serviço de Atendimento — **SA**) de um Laboratório de Análises Clínicas, controlando a emissão de senhas, a fila com priorização dinâmica, o painel de chamadas com áudio, a operação dos guichês, a auditoria e os relatórios gerenciais.

O sistema opera com **3 agentes**:

| Sigla | Agente | Responsabilidade |
|---|---|---|
| **AS** | **Agente Sistema** | Ente computacional (API Python + Banco de Dados) que recebe comandos do Totem e dos terminais dos atendentes, emite senhas, aplica a priorização, atualiza o painel, controla concorrência e persiste dados de auditoria e relatórios. |
| **AA** | **Agente Atendente** | Colaborador autenticado responsável por acionar a chamada da próxima senha, rechamar quando necessário, iniciar, concluir ou registrar ausência no atendimento em seu guichê. Um único AA possui perfil adicional de **Gestor**. |
| **AC** | **Agente Cliente** | Paciente que interage anonimamente com o Totem para emitir sua senha e aguarda a chamada no Painel TV indicando o guichê de atendimento. |

---

## 2. Requisitos Funcionais (RF)

| ID | Nome | Descrição |
|---|---|---|
| **RF-01** | Emissão Anônima de Senhas (Totem) | Permitir que o Agente Cliente (AC) selecione uma das três categorias (**SP** — Senha Prioritária, **SE** — Retirada de Exames ou **SG** — Senha Geral) no totem, sem login e sem coleta de dados pessoais, exibindo comprovante com opção de impressão/compartilhamento. |
| **RF-02** | Numeração Padronizada | Gerar automaticamente cada senha no formato `YYMMDD-PPSQ` (ano, mês, dia com 2 dígitos, tipo `PP` com 2 caracteres e sequência `SQ` de 3 dígitos por prioridade com reinício diário). |
| **RF-03** | Fila e Chamada Priorizada | Permitir que o AA acione a chamada da próxima senha obedecendo rigorosamente ao ciclo `[SP] → [SE \| SG] → [SP] → [SE \| SG]`, com decisão automática pelo AS caso alguma fila esteja vazia. |
| **RF-04** | Painel de Chamadas (TV) | Exibir em destaque a última senha chamada e o respectivo guichê, acompanhados de uma lista contendo **apenas as 5 últimas senhas chamadas**. A próxima senha da fila nunca pode ser exibida no painel. |
| **RF-05** | Chamada Simplificada na Tela da TV e Modo Limpo | Disponibilizar, na tela do Painel TV, controle rápido para o operador autenticado chamar e conduzir senhas de forma simplificada, além de um **Modo TV (Limpo)** que oculta menus e controles para uso exclusivo em monitor de sala de espera. |
| **RF-06** | Anúncio Sonoro e Voz na Chamada | Emitir sinal sonoro e anúncio por voz em português (`pt-BR`) informando a prioridade, o sequencial da senha e o guichê correspondente sempre que uma nova senha for chamada. |
| **RF-07** | Chamar Novamente ("Última chamada") | Disponibilizar ao AA o botão **Chamar Novamente**, repetindo a chamada no painel e reproduzindo o áudio precedido pela expressão **"Última chamada"**. |
| **RF-08** | Gestão do Atendimento no Guichê | Permitir que o AA inicie o atendimento (`EM_ATENDIMENTO`), finalize o atendimento (`ATENDIDA`) com contabilização do tempo desprendido, ou marque a senha como abandonada (`NÃO_COMPARECEU`) após duas chamadas sem comparecimento. |
| **RF-09** | Controle de Expediente (07h às 17h) | Controlar a janela oficial de expediente das **07:00 às 17:00**, bloqueando novas emissões e novas chamadas após o encerramento, permitindo concluir atendimentos já em andamento e descartando senhas remanescentes na fila. |
| **RF-10** | Autenticação e Perfis de Acesso | Prover login exclusivo para Agentes Atendentes (AA), prevendo um **único AA com perfil adicional de Gestor** responsável pelos cadastros e relatórios. |
| **RF-11** | Cadastros Administrativos (Gestor) | Permitir que o Gestor cadastre, ative e desative Agentes Atendentes (AA) e Guichês de atendimento. |
| **RF-12** | Relatórios Diário e Mensal — Quantitativos e TM | Gerar relatórios diário e mensal contendo: quantitativo geral de senhas emitidas e atendidas; quantitativo de emitidas e atendidas por prioridade (`SP`, `SE`, `SG`); relatório de Tempo Médio (`TM`) com comparativo de SLA; taxa de abandono; e indicadores de desempenho por atendente. |
| **RF-13** | Relatório Detalhado de Senhas | Gerar relatório diário e mensal contendo numeração, tipo, data/hora de emissão, data/hora do atendimento e guichê responsável, mantendo os campos de atendimento e guichê **em branco** para senhas não atendidas. |
| **RF-14** | Relatório de Auditoria | Registrar e exibir relatório de auditoria contendo: Atendente (AA), Guichê, Senha, horário da 1ª chamada, horário da 2ª chamada (se houver), horário de início do atendimento e horário de finalização. |
| **RF-15** | Exportação de Relatórios | Permitir a exportação dos relatórios detalhado e de auditoria em formato CSV (compatível com Excel PT-BR) e compartilhamento mobile. |

---

## 3. Requisitos Não Funcionais (RNF)

| ID | Categoria | Descrição |
|---|---|---|
| **RNF-01** | Stack e Arquitetura | Frontend desenvolvido em **React Native (Expo)** com separação em `screens/`, `components/`, `context/`, `services/`, `theme/` e `utils/`; backend REST em **Python (Flask + SQLAlchemy)**; banco de dados **MySQL 8.0** (com fallback SQLite para testes locais). |
| **RNF-02** | Usabilidade e Legibilidade | O Painel de Chamadas deve apresentar alto contraste e escala tipográfica legível a uma **distância mínima de 3 metros**, com fontes monoespaçadas tabulares para os códigos de senha. |
| **RNF-03** | Responsividade Multiplataforma | A interface deve se adaptar adequadamente a smartphones, tablets/totens, monitores de desktop dos guichês e TVs widescreen. |
| **RNF-04** | Concorrência | Quando dois ou mais AA solicitarem a próxima senha simultaneamente, o backend deve garantir atomicidade e impedir atribuição duplicada por meio de transação com `SELECT ... FOR UPDATE SKIP LOCKED` (MySQL 8.0), lock de concorrência e cabeçalho `Idempotency-Key`. |
| **RNF-05** | Disponibilidade e Recuperação de Desastres | O frontend monitora `/api/health` continuamente e espelha o snapshot real da fila em cache local (`AsyncStorage`). Durante queda do banco ou servidor, emissões e chamadas ficam registradas em um journal offline; ao restabelecer o banco, o sistema executa reconciliação idempotente (`POST /api/tickets/reconcile-outage`), atualizando o banco, **retirando definitivamente da fila (`AGUARDANDO`) todas as senhas chamadas durante a inatividade** e gravando log em `outage_reconciliations`. |
| **RNF-06** | Segurança | Senhas de usuários devem ser armazenadas exclusivamente em formato de hash seguro (`Werkzeug`); rotas administrativas e de atendimento exigem token `Bearer` assinado (HMAC-SHA256) com verificação de perfil (RBAC); CORS configurado para origens autorizadas. |
| **RNF-07** | Auditoria e Rastreabilidade | Toda transição de estado de uma senha deve registrar carimbo de data/hora (`timestamp`), identificador do AA e número do guichê, preservando o histórico completo de estados (`state_history`). |
| **RNF-08** | Desempenho e Métricas | O sistema deve quantificar o desempenho operacional comparando o Tempo Médio (`TM`) real de cada prioridade contra as metas do laboratório, monitorando a produtividade individual dos AA e a taxa de abandono frente à média histórica de 5%. |
| **RNF-09** | Conformidade com a LGPD | Em atendimento à Lei nº 13.709/2018 (LGPD), o Agente Cliente (AC) não informa nome, CPF, telefone ou dados de exames no Totem. O sistema trafega e persiste apenas códigos anônimos de fila. |
| **RNF-10** | Acessibilidade | Em atendimento à Lei Brasileira de Inclusão (Lei nº 13.146/2015) e diretrizes WCAG 2.1, a interface deve oferecer controles de escala de fonte (`A-` / `A+`), Modo Alto Contraste (WCAG AAA), codificação dupla (cor + ícone + sigla), anúncios sonoros/voz e marcações semânticas para leitores de tela (`accessibilityLiveRegion`, `accessibilityRole`). |

---

## 4. Regras de Negócio (RN)

* **RN-01 (Categorias de Senha):** O laboratório trabalha exclusivamente com três categorias: **SP** (Senha Prioritária), **SE** (Senha para Retirada de Exames — prioridade operacional especial) e **SG** (Senha Geral).
* **RN-02 (Ordem de Priorização):** A cada novo atendimento deve ser chamada uma prioridade diferente da anterior seguindo o ciclo:
  $$[SP] 
ightarrow [SE \mid SG] 
ightarrow [SP] 
ightarrow [SE \mid SG]$$
  Quando houver `SP`, ela é chamada primeiro; em seguida, prioriza-se `SE` (se disponível) e depois `SG`. Se alguma fila estiver vazia, o AS decide automaticamente pela próxima fila disponível respeitando a hierarquia.
* **RN-03 (Tempo Médio de Atendimento — TM):**
  * **SP:** média de **15 minutos**, variando ± 5 minutos em igual distribuição.
  * **SE:** média inferior a **2 minutos** (1 minuto em 95% dos SA e 5 minutos em 5% dos SA).
  * **SG:** média de **5 minutos**, variando ± 3 minutos em igual distribuição.
* **RN-04 (Formatação da Numeração):** Toda senha segue o padrão `YYMMDD-PPSQ`, onde `YY` é o ano (2 dígitos), `MM` o mês (2 dígitos), `DD` o dia (2 dígitos), `PP` o tipo (`SP`, `SE` ou `SG`) e `SQ` a sequência de 3 dígitos reiniciada diariamente por tipo.
* **RN-05 (Guichês Multifuncionais):** Não existem guichês exclusivos por prioridade; qualquer guichê ativo pode atender senhas `SP`, `SE` ou `SG`. Um guichê não pode manter duas senhas ativas simultaneamente.
* **RN-06 (Horário de Expediente):** O atendimento ocorre das **07:00 às 17:00**. Atendimentos já iniciados às 17:00 devem ser finalizados pelo AA; senhas que permanecerem aguardando na fila ao encerramento devem ser descartadas.
* **RN-07 (Regra do Painel de Chamadas):** O painel exibe exclusivamente as **5 últimas senhas chamadas**. A próxima senha nunca é exibida antecipadamente, pois uma nova senha de maior prioridade pode ser emitida antes do próximo acionamento pelo AA.
* **RN-08 (Abandono de Senha):** Após **duas chamadas** (1ª chamada + *Chamar Novamente* com aviso de *"Última chamada"*) sem comparecimento do cliente ao guichê, o sistema considera a senha abandonada (`NÃO_COMPARECEU`) e libera o guichê para a próxima prioridade. Historicamente, cerca de **5%** das senhas emitidas não são atendidas por responsabilidade do AC.
* **RN-09 (Perfil Único de Gestor):** Apenas um único Agente Atendente possui perfil adicional de Gestor; novos operadores cadastrados recebem somente o perfil `ATENDENTE (AA)`.
* **RN-10 (Campos em Branco no Relatório Detalhado):** Senhas não atendidas (aguardando, descartadas ou `NÃO_COMPARECEU`) devem apresentar os campos de data/hora de atendimento e guichê em branco no relatório detalhado.

---

## 5. Máquina de Estados das Senhas

```text
EMITIDA
  ↓
AGUARDANDO ────────────────────────► [DESCARTADA ao fim do expediente (17h)]
  ↓ (1ª chamada pelo AA)
CHAMADA ───────────────────────────► EM_ATENDIMENTO ──► ATENDIDA
  ↓ (Botão "Chamar Novamente" — "Última chamada")
CHAMADA_NOVAMENTE ─────────────────► EM_ATENDIMENTO ──► ATENDIDA
  ↓ (Cliente não comparece após 2 chamadas)
NÃO_COMPARECEU
```

| Estado | Descrição | Próximos Estados Permitidos |
|---|---|---|
| `EMITIDA` | Senha gerada no Totem pelo AC. | `AGUARDANDO` |
| `AGUARDANDO` | Na fila aguardando chamada pelo AS/AA. | `CHAMADA` *(ou descartada após 17h)* |
| `CHAMADA` | 1ª chamada exibida no painel com anúncio de voz. | `EM_ATENDIMENTO`, `CHAMADA_NOVAMENTE` |
| `CHAMADA_NOVAMENTE` | 2ª chamada exibida no painel precedida por *"Última chamada"*. | `EM_ATENDIMENTO`, `NÃO_COMPARECEU` |
| `EM_ATENDIMENTO` | Cliente presente no guichê; cronômetro de duração ativo. | `ATENDIDA` |
| `ATENDIDA` | Atendimento finalizado pelo AA; duração e auditoria fechadas. | *(Estado final)* |
| `NÃO_COMPARECEU` | Senha abandonada após 2 chamadas sem comparecimento. | *(Estado final)* |

---

## 6. Casos de Uso Principais

| ID | Caso de Uso | Ator Principal | Resumo |
|---|---|---|---|
| **UC-01** | Emitir Senha no Totem | AC (Cliente) | Cliente seleciona `SP`, `SE` ou `SG`, recebe código `YYMMDD-PPSQ` anonimamente e visualiza/imprime o comprovante. |
| **UC-02** | Acompanhar Painel de Chamadas | AC (Cliente) | Cliente acompanha a senha atual, o guichê, o anúncio por voz e as últimas 5 chamadas no monitor da sala de espera. |
| **UC-03** | Autenticar no Terminal | AA / Gestor | Operador informa e-mail e senha corporativos para liberar funções de guichê (e gestão, caso seja o Gestor). |
| **UC-04** | Chamar e Conduzir Atendimento | AA (Atendente) | Operador seleciona o guichê, chama próxima senha (no Terminal ou direto na Tela da TV), inicia, rechama se necessário, finaliza ou registra ausência. |
| **UC-05** | Consultar e Exportar Relatórios | Gestor | Gestor alterna entre visão Diária e Mensal, analisa KPIs/TM/SLA, audita chamadas e exporta dados em CSV. |
| **UC-06** | Gerenciar Cadastros e Contingência | Gestor | Gestor cadastra AA e guichês, controla expediente e testa recuperação de desastres. |
