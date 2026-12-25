using FluentValidation;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Features.AuditLog.Shared
{
    public sealed class AuditEventFilterValidator : AbstractValidator<IAuditEventFilterRequest>
    {
        public AuditEventFilterValidator()
        {
            RuleFor(request => request.Type)
                .Must(type => AuditEventFilterRules.TryParseTypes(type, out _))
                .WithMessage($"Type must be one or more of {string.Join(", ", AuditEventTypes.All)}, separated by commas.");

            RuleFor(request => request.Actor)
                .MaximumLength(User.LoginMaxLength)
                .WithMessage($"Actor must be a login of at most {User.LoginMaxLength} characters.");

            RuleFor(request => request.From)
                .Must(from => QueryValues.TryParseTime(from, out _))
                .WithMessage("From must be an ISO 8601 date and time.");

            RuleFor(request => request.To)
                .Must(to => QueryValues.TryParseTime(to, out _))
                .WithMessage("To must be an ISO 8601 date and time.")
                .DependentRules(() =>
                {
                    RuleFor(request => request.To)
                        .Must((request, to) => AuditEventFilterRules.IsAfterFrom(request.From, to))
                        .WithMessage("To must be later than From.");
                });
        }
    }
}
