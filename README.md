# Futeboleiros OFC — Lista de Inscrição do Racha

Sistema web para substituir a lista manual compartilhada no WhatsApp. Os jogadores acompanham a lista em tempo real, digitam o nome e recebem a próxima posição disponível, definida de forma atômica pelo PostgreSQL.

## Acesso

**[Abrir a lista do Futeboleiros OFC](https://pedrobatista2024.github.io/lista-futiboleiros-ofc/)**

## Regras da lista

- Até 4 goleiros, gerenciados exclusivamente pelo administrador;
- jogadores de linha 1 a 20 ficam como titulares;
- jogadores 21 a 24 ficam como reservas;
- jogadores a partir do 25º entram na lista de espera;
- remoções promovem automaticamente os próximos jogadores ativos;
- a ordem e o horário oficial são definidos pelo banco, não pelo celular.

## Recursos

- inscrição rápida pelo celular;
- confirmação com categoria, posição e horário;
- atualização automática da lista;
- proteção contra inscrição duplicada acidental no navegador;
- compartilhamento administrativo e cópia formatada para WhatsApp, incluindo pagamentos;
- área administrativa protegida por Supabase Auth;
- inclusão administrativa de jogadores sem limite, mantendo a ordem automática;
- histórico preservado por soft delete;
- status de pagamento público (`pago` ou `pendente`), alterado somente pelo administrador;
- suporte a diferentes edições do racha.

## Páginas

- `index.html`: lista e inscrição pública;
- `admin.html`: painel restrito do administrador;
- `tests/concurrency-test.html`: teste controlado de 30 inscrições simultâneas.

As instruções privadas de configuração do banco permanecem no arquivo local `SUPABASE_SETUP.md`, que não é publicado pelo repositório.
