using Microsoft.EntityFrameworkCore;

namespace QuestClass.Core.Common.Persistence
{
    public static class Transactions
    {
        /// <summary>
        /// Runs <paramref name="work"/> in one transaction: everything it writes is saved, or nothing is. Retries are
        /// enabled on the connection, so a transaction must run inside the execution strategy, which repeats the whole
        /// work when a try fails on a transient error.
        /// </summary>
        public static Task<TResult> InTransactionAsync<TResult>(
            this CoreDbContext dbContext,
            Func<CancellationToken, Task<TResult>> work,
            CancellationToken cancellationToken = default)
        {
            var strategy = dbContext.Database.CreateExecutionStrategy();

            return strategy.ExecuteAsync(async () =>
            {
                await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

                var result = await work(cancellationToken);

                await transaction.CommitAsync(cancellationToken);

                return result;
            });
        }
    }
}
