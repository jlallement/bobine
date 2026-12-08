// Lecture de l'accessibilité du simulateur (fiche 340, ADR-0090). La technique (requêtes
// `AXPTranslatorRequest` portées par `-[SimDevice sendAccessibilityRequestAsync:…]`, requête
// « plusieurs attributs », numéros des types de requête) a été relevée dans idb (Meta, MIT, voir
// IDB_REVISION) ; ce code est réécrit.
#import "CSimBridge.h"

#import <dlfcn.h>
#import <objc/message.h>

NSString *const BSAccessibilityErrorDomain = @"BobineSimHelper.Accessibility";
const NSInteger BSAccessibilityTimeout = 2;
const NSInteger BSAccessibilityNoAnswer = 3;

static NSString *const BSTranslationPath =
    @"/System/Library/PrivateFrameworks/AccessibilityPlatformTranslation.framework/"
    @"AccessibilityPlatformTranslation";

/// Types de requête du traducteur.
static const unsigned long long BSRequestFrontmostApplication = 4;
static const unsigned long long BSRequestMultipleAttributes = 5;
/// Client « XCTest » : l'application répond avec l'arbre détaillé (celui d'AXe 2.0.4), pas la vue
/// resserrée d'une aide technique.
static const unsigned long long BSClientXCTest = 4;

static NSError *BSAXError(NSInteger code, NSString *message) {
  return [NSError errorWithDomain:BSAccessibilityErrorDomain
                             code:code
                         userInfo:@{NSLocalizedDescriptionKey : message}];
}

/// Réponse partagée entre l'attente et un rappel qui peut arriver après elle.
@interface BSAnswer : NSObject
@property(atomic, strong, nullable) id response;
@end
@implementation BSAnswer
@end

@implementation BSAccessibility {
  BSDevice *_device;
  dispatch_queue_t _completionQueue;
}

- (nullable instancetype)initWithDevice:(BSDevice *)device error:(NSError **)error {
  static NSString *failure = nil;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    if (dlopen(BSTranslationPath.fileSystemRepresentation, RTLD_NOW) == NULL) {
      const char *reason = dlerror();
      failure = [NSString stringWithFormat:@"AccessibilityPlatformTranslation could not be loaded: %s",
                                           reason ?: "unknown"];
    } else if (NSClassFromString(@"AXPTranslatorRequest") == nil ||
               NSClassFromString(@"AXPTranslationObject") == nil) {
      failure = @"AccessibilityPlatformTranslation has no translator request classes";
    }
  });
  if (failure != nil) {
    if (error) *error = BSAXError(1, failure);
    return nil;
  }
  self = [super init];
  if (self == nil) return nil;
  _device = device;
  _completionQueue = dispatch_queue_create("bobine.accessibility.answers", DISPATCH_QUEUE_SERIAL);
  return self;
}

/// Envoie une requête et attend sa réponse au plus `timeout` secondes : son `resultData` (qui peut
/// être nil). Pas de réponse du tout : erreur `BSAccessibilityNoAnswer`.
- (nullable id)send:(unsigned long long)type
        translation:(id)translation
         parameters:(NSDictionary *)parameters
            timeout:(NSTimeInterval)timeout
              error:(NSError **)error {
  id request = nil;
  @try {
    request = ((id (*)(id, SEL, id))objc_msgSend)(NSClassFromString(@"AXPTranslatorRequest"),
                                                  NSSelectorFromString(@"requestWithTranslation:"), translation);
    [request setValue:@(type) forKey:@"requestType"];
    [request setValue:@(BSClientXCTest) forKey:@"clientType"];
    [request setValue:parameters forKey:@"parameters"];
  } @catch (NSException *exception) {
    if (error) *error = BSAXError(1, [NSString stringWithFormat:@"%@: %@", exception.name, exception.reason ?: @""]);
    return nil;
  }
  if (request == nil) {
    if (error) *error = BSAXError(1, @"Could not build an accessibility request");
    return nil;
  }
  BSAnswer *answer = [BSAnswer new];
  dispatch_semaphore_t answered = dispatch_semaphore_create(0);
  BOOL sent = [_device sendAccessibilityRequest:request
                                        onQueue:_completionQueue
                                     completion:^(id response) {
                                       answer.response = response;
                                       dispatch_semaphore_signal(answered);
                                     }
                                          error:error];
  if (!sent) return nil;
  if (dispatch_semaphore_wait(answered, dispatch_time(DISPATCH_TIME_NOW, (int64_t)(timeout * NSEC_PER_SEC))) != 0) {
    if (error)
      *error = BSAXError(BSAccessibilityTimeout,
                         [NSString stringWithFormat:@"The simulator's accessibility service did not answer within %.0f s",
                                                    timeout]);
    return nil;
  }
  id response = answer.response;
  if (response == nil) {
    if (error) *error = BSAXError(BSAccessibilityNoAnswer, @"The simulator's accessibility service gave no answer");
    return nil;
  }
  @try {
    return [response valueForKey:@"resultData"];
  } @catch (NSException *exception) {
    if (error) *error = BSAXError(1, [NSString stringWithFormat:@"%@: %@", exception.name, exception.reason ?: @""]);
    return nil;
  }
}

- (nullable id)frontmostWithTimeout:(NSTimeInterval)timeout error:(NSError **)error {
  id empty = [NSClassFromString(@"AXPTranslationObject") new];
  NSError *inner = nil;
  id result = [self send:BSRequestFrontmostApplication
             translation:empty
              parameters:@{@"displayId" : @0}
                 timeout:timeout
                   error:&inner];
  // Pas de réponse : comme pas d'application (mise en route) ; la lecture le borne (fiche 340).
  if (inner != nil && !([inner.domain isEqualToString:BSAccessibilityErrorDomain] && inner.code == BSAccessibilityNoAnswer)) {
    if (error) *error = inner;
    return nil;
  }
  return [result isKindOfClass:NSClassFromString(@"AXPTranslationObject")] ? result : nil;
}

- (nullable NSDictionary<NSNumber *, id> *)attributes:(NSArray<NSNumber *> *)attributes
                                            ofElement:(id)element
                                              timeout:(NSTimeInterval)timeout
                                                error:(NSError **)error {
  NSError *inner = nil;
  id result = [self send:BSRequestMultipleAttributes
             translation:element
              parameters:@{@"attributes" : attributes}
                 timeout:timeout
                   error:&inner];
  if (inner != nil) {
    if (error) *error = inner;
    return nil;
  }
  if (![result isKindOfClass:NSDictionary.class]) {
    if (error)
      *error = BSAXError(BSAccessibilityNoAnswer,
                         [NSString stringWithFormat:@"The simulator's accessibility service answered without attributes (%@)",
                                                    result == nil ? @"nothing" : NSStringFromClass([result class])]);
    return nil;
  }
  NSMutableDictionary<NSNumber *, id> *values = [NSMutableDictionary dictionary];
  [(NSDictionary *)result enumerateKeysAndObjectsUsingBlock:^(id key, id value, BOOL *stop) {
    if ([key isKindOfClass:NSNumber.class]) values[key] = value;
  }];
  return values;
}

+ (pid_t)processOfElement:(id)element {
  @try {
    id pid = [element valueForKey:@"pid"];
    return [pid isKindOfClass:NSNumber.class] ? [(NSNumber *)pid intValue] : -1;
  } @catch (NSException *exception) {
    return -1;
  }
}

+ (NSString *)identityOfElement:(id)element {
  @try {
    return [NSString stringWithFormat:@"%@:%@", [element valueForKey:@"pid"], [element valueForKey:@"objectID"]];
  } @catch (NSException *exception) {
    return [NSString stringWithFormat:@"%p", element];
  }
}

@end
