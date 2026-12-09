using System.Reflection;
using Microsoft.AspNetCore.Mvc.ApiExplorer;
using Microsoft.OpenApi;
using Swashbuckle.AspNetCore.SwaggerGen;

namespace QuestClass.Core.Common.Api
{
    /// <summary>
    /// The JSON endpoint has a multipart twin at the same address (another endpoint with
    /// <c>[Consumes("multipart/form-data")]</c>). OpenAPI allows one operation per address and method, so the document
    /// keeps this one and adds the form of <see cref="FormType"/> as its second body.
    /// </summary>
    [AttributeUsage(AttributeTargets.Method)]
    public sealed class AlsoConsumesFormAttribute : Attribute
    {
        public AlsoConsumesFormAttribute(Type formType)
        {
            FormType = formType;
        }

        public Type FormType { get; }
    }

    public sealed class AlsoConsumesFormOperationFilter : IOperationFilter
    {
        private const string MultipartFormData = "multipart/form-data";

        /// <summary>Keeps the operation of the endpoint marked with <see cref="AlsoConsumesFormAttribute"/>.</summary>
        public static ApiDescription ResolveConflict(IEnumerable<ApiDescription> descriptions)
        {
            var candidates = descriptions.ToList();

            return candidates.FirstOrDefault(description => FormTypeOf(description) is not null)
                ?? throw new InvalidOperationException(
                    $"Two endpoints share {candidates[0].HttpMethod} /{candidates[0].RelativePath}; mark the JSON one " +
                    $"with [{nameof(AlsoConsumesFormAttribute)}].");
        }

        public void Apply(OpenApiOperation operation, OperationFilterContext context)
        {
            var formType = FormTypeOf(context.ApiDescription);

            if (formType is null || operation.RequestBody?.Content is null)
            {
                return;
            }

            var schema = new OpenApiSchema
            {
                Type = JsonSchemaType.Object,
                Properties = new Dictionary<string, IOpenApiSchema>()
            };

            foreach (var property in formType.GetProperties(BindingFlags.Public | BindingFlags.Instance))
            {
                var name = char.ToLowerInvariant(property.Name[0]) + property.Name[1..];
                schema.Properties[name] = context.SchemaGenerator.GenerateSchema(property.PropertyType, context.SchemaRepository);
            }

            operation.RequestBody.Content[MultipartFormData] = new OpenApiMediaType { Schema = schema };
        }

        private static Type? FormTypeOf(ApiDescription description)
        {
            return description.ActionDescriptor.EndpointMetadata.OfType<AlsoConsumesFormAttribute>().FirstOrDefault()?.FormType;
        }
    }
}
