using QuestClass.Core.Common.Api;
using QuestClass.Core.Entities;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Users.ListAccounts
{
    /// <summary>
    /// The query of GET /api/core/admin/users. Every value is read as text and checked by
    /// <see cref="ListAccountsValidator"/>, so a wrong one is a 400 keyed by its name (errors.Role, errors.Page).
    /// </summary>
    public sealed class ListAccountsRequest
    {
        public const int QueryMaxLength = 100;
        public const int DefaultPageSize = 25;
        public const int MaxPageSize = 100;

        public const string ActiveStatus = "active";
        public const string DeletedStatus = "deleted";

        /// <summary>Part of the login or of "First Last", letter case and Polish letters ignored.</summary>
        public string? Query { get; init; }

        /// <summary>admin, teacher or student.</summary>
        public string? Role { get; init; }

        /// <summary>Accounts that last signed in before this moment (ISO 8601); never signed in ones are left out.</summary>
        public string? LastLoginBefore { get; init; }

        /// <summary>true: only accounts that never signed in. Cannot go with lastLoginBefore.</summary>
        public string? NeverLoggedIn { get; init; }

        /// <summary>active (default) or deleted.</summary>
        public string? Status { get; init; }

        /// <summary>The page, from 1 (default 1).</summary>
        public string? Page { get; init; }

        /// <summary>Accounts on a page, 1 to 100 (default 25).</summary>
        public string? PageSize { get; init; }

        /// <summary>No value is false; otherwise true or false in any letter case.</summary>
        public static bool TryParseFlag(string? value, out bool flag)
        {
            flag = false;

            return string.IsNullOrWhiteSpace(value) || bool.TryParse(value.Trim(), out flag);
        }

        public static bool TryParseStatus(string? value, out bool deleted)
        {
            var status = string.IsNullOrWhiteSpace(value) ? ActiveStatus : value.Trim().ToLowerInvariant();
            deleted = status == DeletedStatus;

            return status is ActiveStatus or DeletedStatus;
        }

        /// <summary>The filter of a request that <see cref="ListAccountsValidator"/> has accepted.</summary>
        public AdminUserFilter ToFilter()
        {
            Role? role = null;

            if (!string.IsNullOrWhiteSpace(Role))
            {
                if (!RoleExtensions.TryParseApiName(Role, out var parsedRole))
                {
                    throw new InvalidOperationException("The request must be validated before it is handled.");
                }

                role = parsedRole;
            }

            if (!QueryValues.TryParseTime(LastLoginBefore, out var lastLoginBefore)
                || !TryParseFlag(NeverLoggedIn, out var neverLoggedIn)
                || !TryParseStatus(Status, out var deleted))
            {
                throw new InvalidOperationException("The request must be validated before it is handled.");
            }

            return new AdminUserFilter(
                string.IsNullOrWhiteSpace(Query) ? null : Query.Trim(),
                role,
                lastLoginBefore,
                neverLoggedIn,
                deleted);
        }
    }
}
