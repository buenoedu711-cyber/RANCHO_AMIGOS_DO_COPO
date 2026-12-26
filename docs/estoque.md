# Controle de estoque

O módulo registra entradas e saídas de produtos, mantém o saldo atualizado no banco e guarda o histórico de movimentações.

- Entradas são registradas como `purchase`.
- Saídas manuais são registradas como `loss`.
- Vendas baixam o estoque de forma transacional como `sale`.
- Operações exigem associação ativa do usuário ao estabelecimento.
- O banco bloqueia saídas acima do saldo disponível.
