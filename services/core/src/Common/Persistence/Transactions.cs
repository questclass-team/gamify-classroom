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

        /// <summary>
        /// Runs <paramref name="work"/> in one transaction that holds the user's lock and saves what it changed, so
        /// changes of one user's personal data run one after another: two requests at once cannot both take the last
        /// free place or the same folder name.
        /// </summary>
        public static Task<TResult> InUserTransactionAsync<TResult>(
            this CoreDbContext dbContext,
            Guid userId,
            Func<Task<TResult>> work,
            CancellationToken cancellationToken = default)
        {
            return dbContext.InTransactionAsync(
                async token =>
                {
                    // Everything is read again under the lock, also when a failed try is repeated.
                    dbContext.ChangeTracker.Clear();

                    // NO KEY: rows that refer to the user (a hand-in, a refresh token) can still be added meanwhile.
                    await dbContext.Database.ExecuteSqlAsync(
                        $"SELECT 1 FROM core.users WHERE id = {userId} FOR NO KEY UPDATE",
                        token);

                    var result = await work();
                    await dbContext.SaveChangesAsync(token);

                    return result;
                },
                cancellationToken);
        }
    }
}
