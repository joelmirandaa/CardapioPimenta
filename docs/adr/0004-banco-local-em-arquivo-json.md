# ADR-0004: Banco local em arquivo JSON

- **Status:** Aceito
- **Data:** 2026-12-18
- **Decisores:** Dono do projeto

## Contexto
Volume pequeno (13 mesas, dezenas a centenas de pedidos por dia), um único processo servidor, e a exigência de não instalar nada.

## Decisão
Guardar o estado em `dados/banco.json`: mantido em memória, gravado no disco com atraso de 300 ms (agrupa gravações) de forma **atômica** (arquivo `.tmp` + `rename`). Pedidos e chamados com mais de 60 dias são apagados ao iniciar.

## Consequências
- **Positivas:** zero dependência; backup = copiar a pasta `dados/`; arquivo legível.
- **Negativas / custos:** não escala para vários servidores nem para milhões de registros; consultas são filtros em memória.
- **Gatilho para rever:** relatórios por período (RF-019) ou mais de ~50 mil pedidos guardados → migrar para SQLite (`node:sqlite`).

## Alternativas consideradas
- **SQLite (`better-sqlite3`):** módulo nativo complica o executável único. `node:sqlite` ainda era experimental quando o projeto começou.
- **PostgreSQL/MySQL:** exige instalação e manutenção, contrariando o "baixa e roda".
