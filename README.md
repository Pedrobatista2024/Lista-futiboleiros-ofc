# Futeboleiros OFC — Lista de Inscrição do Racha

Sistema web para substituir a lista manual compartilhada no WhatsApp. Os jogadores acompanham a lista em tempo real, digitam o nome e recebem a próxima posição disponível, definida de forma atômica pelo PostgreSQL.

## Acesso

**[Abrir a lista do Futeboleiros OFC](https://pedrobatista2024.github.io/lista-futiboleiros-ofc/)**

## Regras da lista

O administrador define o número de times de cada edição. Para cada time, o sistema disponibiliza 1 vaga de goleiro, 5 vagas de jogadores titulares e 1 vaga de reserva. Os demais entram na lista de espera.

Por exemplo, uma edição com 4 times possui 4 goleiros, 20 titulares e 4 reservas. Uma edição com 5 times possui 5 goleiros, 25 titulares e 5 reservas.

- goleiros são gerenciados exclusivamente pelo administrador;
- a capacidade se adapta automaticamente ao número de times;
- o número de times pode ser editado sem alterar a ordem original;
- uma redução é bloqueada enquanto houver goleiros acima do novo limite;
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
